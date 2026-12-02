#!/usr/bin/env node
/**
 * Laris Print Bridge
 *
 * Server kecil di komputer kasir Windows yang menerima struk dari aplikasi Laris
 * (PWA di browser) lalu mencetaknya langsung ke printer Windows tanpa dialog,
 * memakai driver printer (GDI / System.Drawing lewat PowerShell).
 *
 * Cara ini cocok untuk printer thermal USB 58mm yang sudah terpasang sebagai
 * printer Windows. Tidak butuh paket npm: cukup Node.js 18+.
 *
 *   node laris-print-bridge.mjs            # dengarkan di http://127.0.0.1:9123
 *   PORT=9200 node laris-print-bridge.mjs
 *   node laris-print-bridge.mjs --dry-run  # uji tanpa Windows/printer
 *
 * Endpoint:
 *   GET  /health    -> { ok, version, platform, dryRun }
 *   GET  /printers  -> { printers: [{ name, isDefault }] }
 *   POST /print     <- { printerName, mode?: 'driver'|'escpos', lines: ReceiptLine[], data?: base64, paperWidth: '58mm'|'80mm', title? }
 *
 * mode 'driver' (bawaan): struk digambar lewat driver Windows.
 * mode 'escpos': byte ESC/POS dari Laris (data, base64) dikirim mentah ke spooler
 *   Windows. Cocok untuk printer Bluetooth/USB yang dipasang sebagai
 *   "Generic / Text Only" atau lewat port COM Bluetooth.
 */
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { unlink, writeFile } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const VERSION = '1.1.0'
const run = promisify(execFile)
const here = path.dirname(fileURLToPath(import.meta.url))
const SCRIPT = path.join(here, 'print-receipt.ps1')
const RAW_SCRIPT = path.join(here, 'print-raw.ps1')
const HOST = process.env.HOST || '127.0.0.1'
const PORT = Number(process.env.PORT || 9123)
const DRY_RUN = process.argv.includes('--dry-run')
/** Batasi asal (origin) yang boleh mencetak, dipisah koma. Kosong = semua asal. */
const ALLOWED = (process.env.LARIS_ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

const LINE_KINDS = new Set(['text', 'pair', 'divider', 'feed'])

function powershell(args, timeout) {
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', ...args], { windowsHide: true, timeout, maxBuffer: 1024 * 1024 })
}

async function listPrinters() {
  if (DRY_RUN) return [{ name: 'Printer Uji (dry run)', isDefault: true }]
  const cmd = [
    'Add-Type -AssemblyName System.Drawing',
    '$def = (New-Object System.Drawing.Printing.PrinterSettings).PrinterName',
    '$list = @([System.Drawing.Printing.PrinterSettings]::InstalledPrinters | ForEach-Object { [PSCustomObject]@{ name = [string]$_; isDefault = ($_ -eq $def) } })',
    'ConvertTo-Json -InputObject $list -Compress',
  ].join('; ')
  const { stdout } = await powershell(['-Command', cmd], 10000)
  const out = stdout.trim()
  if (!out) return []
  const parsed = JSON.parse(out)
  return Array.isArray(parsed) ? parsed : [parsed]
}

class BadRequest extends Error {}

function validate(body) {
  if (!body || typeof body !== 'object') throw new BadRequest('Data cetak tidak valid.')
  const { printerName, lines, paperWidth = '58mm', title = 'Struk Laris', mode = 'driver', data } = body
  if (typeof printerName !== 'string' || !printerName.trim()) throw new BadRequest('Printer belum dipilih.')
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 500) throw new BadRequest('Isi struk kosong atau terlalu panjang.')
  for (const l of lines) {
    if (!l || !LINE_KINDS.has(l.kind)) throw new BadRequest('Baris struk tidak dikenal.')
  }
  if (paperWidth !== '58mm' && paperWidth !== '80mm') throw new BadRequest('Lebar kertas harus 58mm atau 80mm.')
  if (mode !== 'driver' && mode !== 'escpos') throw new BadRequest('Mode cetak tidak dikenal.')
  let raw = null
  if (mode === 'escpos') {
    if (typeof data !== 'string' || !data) throw new BadRequest('Data ESC/POS kosong.')
    raw = Buffer.from(data, 'base64')
    if (!raw.length || raw.length > 256 * 1024) throw new BadRequest('Data ESC/POS tidak valid.')
  }
  return { printerName: printerName.trim(), lines, paperWidth, title: String(title).slice(0, 64), mode, raw }
}

async function printReceipt(body) {
  const { raw, ...payload } = validate(body)
  if (DRY_RUN) {
    console.log(`[dry-run] cetak ${payload.mode} ${raw ? raw.length + ' byte' : payload.lines.length + ' baris'} ke "${payload.printerName}"`)
    return { ok: true, printerName: payload.printerName, mode: payload.mode, dryRun: true }
  }
  const id = randomUUID()
  if (payload.mode === 'escpos') {
    const bin = path.join(os.tmpdir(), `laris-receipt-${id}.bin`)
    try {
      await writeFile(bin, raw)
      await powershell(['-ExecutionPolicy', 'Bypass', '-File', RAW_SCRIPT, '-PrinterName', payload.printerName, '-DataPath', bin, '-Title', payload.title], 20000)
      return { ok: true, printerName: payload.printerName, mode: 'escpos' }
    } finally {
      await unlink(bin).catch(() => {})
    }
  }
  const tmp = path.join(os.tmpdir(), `laris-receipt-${id}.json`)
  try {
    await writeFile(tmp, JSON.stringify(payload), 'utf8')
    await powershell(['-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-PayloadPath', tmp], 20000)
    return { ok: true, printerName: payload.printerName, mode: 'driver' }
  } finally {
    await unlink(tmp).catch(() => {})
  }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.setEncoding('utf8')
    req.on('data', (chunk) => {
      body += chunk
      if (body.length > 512 * 1024) {
        reject(new Error('Data cetak terlalu besar.'))
        req.destroy()
      }
    })
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {})
      } catch {
        reject(new Error('Format JSON tidak valid.'))
      }
    })
    req.on('error', reject)
  })
}

function cors(req, res) {
  const origin = req.headers.origin
  if (!origin) return true
  if (ALLOWED.length && !ALLOWED.includes(origin)) return false
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Vary', 'Origin')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  // Chrome: izinkan halaman HTTPS publik memanggil server lokal (Private Network Access).
  res.setHeader('Access-Control-Allow-Private-Network', 'true')
  res.setHeader('Access-Control-Max-Age', '600')
  return true
}

function send(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

const server = http.createServer(async (req, res) => {
  if (!cors(req, res)) return send(res, 403, { error: 'Asal aplikasi ini tidak diizinkan mencetak.' })
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    return res.end()
  }
  const url = (req.url || '').split('?')[0]
  try {
    if (req.method === 'GET' && (url === '/' || url === '/health')) {
      return send(res, 200, { ok: true, name: 'laris-print-bridge', version: VERSION, platform: process.platform, dryRun: DRY_RUN })
    }
    if (req.method === 'GET' && url === '/printers') {
      return send(res, 200, { printers: await listPrinters() })
    }
    if (req.method === 'POST' && url === '/print') {
      return send(res, 200, await printReceipt(await readJson(req)))
    }
    return send(res, 404, { error: 'Tidak ditemukan.' })
  } catch (err) {
    const msg = (err && (err.stderr?.toString().trim() || err.message)) || 'Gagal mencetak.'
    console.error('[laris-print-bridge]', msg)
    return send(res, err instanceof BadRequest ? 400 : 500, { error: msg.split('\n')[0].slice(0, 300) })
  }
})

if (process.platform !== 'win32' && !DRY_RUN) {
  console.warn('Peringatan: bridge ini memakai PowerShell Windows. Di sistem lain jalankan dengan --dry-run untuk uji.')
}

server.listen(PORT, HOST, () => {
  console.log(`Laris Print Bridge ${VERSION} siap di http://${HOST}:${PORT}${DRY_RUN ? ' (dry run)' : ''}`)
  console.log('Biarkan jendela ini terbuka selama kasir berjalan.')
})
