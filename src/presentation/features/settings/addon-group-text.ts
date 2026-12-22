import type { AddonGroup } from '@/domain/entities/menu'
import type { TFunction } from '../../i18n/useT'

/** Ringkasan aturan, mis. "Wajib · pilih 1" atau "Opsional · maks. 3". */
export const groupRuleText = (t: TFunction, g: Pick<AddonGroup, 'required' | 'multiple' | 'maxSelect'>): string =>
  `${t(g.required ? 'grp.rule.required' : 'grp.rule.optional')} · ${
    !g.multiple ? t('grp.rule.one') : g.maxSelect ? t('grp.rule.max', { n: g.maxSelect }) : t('grp.rule.many')
  }`
