// 劳酬账本：账户/周期规则/借贷/信用卡/导入/快捷记账的 handler 集合
import { useAccounts } from '../../modules/reward/accounts'
import { useRecurring, nextOccurrenceAfter, toRecurringDraft, type RecurringRule } from '../../modules/reward/recurring'
import { useLoans, type LoanRecord } from '../../modules/reward/loan'
import { useCreditCards, type CreditCardRecord } from '../../modules/reward/credit-card'
import { dedupe, type ImportRow, type ImportSource } from '../../modules/reward/importer'
import { quickEntryToRecord, type QuickEntryDraft } from '../../modules/reward/nlp-entry'
import type { RewardRecord } from '../../modules/reward/reward-list'

export interface IRewardLedgerStores {
  accounts: ReturnType<typeof useAccounts>
  recurring: ReturnType<typeof useRecurring>
  loans: ReturnType<typeof useLoans>
  creditCards: ReturnType<typeof useCreditCards>
}

export interface IRewardLedgerDeps {
  records: () => RewardRecord[]
  saveRecords: (list: RewardRecord[]) => void
  stores?: IRewardLedgerStores
}

export function useRewardLedger(deps: IRewardLedgerDeps) {
  const accounts = deps.stores?.accounts ?? useAccounts()
  const recurring = deps.stores?.recurring ?? useRecurring()
  const loans = deps.stores?.loans ?? useLoans()
  const creditCardsStore = deps.stores?.creditCards ?? useCreditCards()

  const transfers = accounts.transfers
  const recurringRules = recurring.rules
  const loanRecords = loans.records
  const accountList = accounts.accounts
  const creditCards = creditCardsStore.records

  // ---- 周期记账（INCR-22）：建/改/删规则、到期入账或跳过 ----
  function onCreateRule(data: Omit<RecurringRule, 'id' | 'nextRunAt'>): void {
    recurring.create(data)
  }
  function onUpdateRule(payload: { id: string; patch: Partial<RecurringRule> }): void {
    recurring.update(payload.id, payload.patch)
  }
  function onRemoveRule(id: string): void {
    recurring.remove(id)
  }
  function onApplyRule(rule: RecurringRule): void {
    const draft = toRecurringDraft(rule, rule.nextRunAt)
    const newRecord: RewardRecord = {
      id: `rec-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      type: draft.type,
      category: draft.category,
      amount: draft.amount,
      description: draft.description,
      at: new Date(`${draft.at}T12:00:00`).toISOString(),
      account: draft.account,
      bizId: `rec-${rule.id}-${draft.at}`,
    }
    deps.saveRecords([...deps.records(), newRecord])
    recurring.update(rule.id, { nextRunAt: nextOccurrenceAfter(rule, rule.nextRunAt) })
  }
  function onSkipRule(rule: RecurringRule): void {
    recurring.update(rule.id, { nextRunAt: nextOccurrenceAfter(rule, rule.nextRunAt) })
  }

  // ---- 自然语言快速记账（INCR-24）：草稿 → 一键落库 ----
  function onQuickCommit(draft: QuickEntryDraft): void {
    deps.saveRecords([...deps.records(), quickEntryToRecord(draft)])
  }

  // ---- 借贷/往来（INCR-25）----
  function onLoanCreate(data: Omit<LoanRecord, 'id' | 'settlements'>): void {
    loans.create(data)
  }
  function onLoanSettle(payload: { id: string; amount: number; at: string; note?: string }): void {
    loans.settle(payload.id, payload.amount, payload.at, payload.note)
  }
  function onLoanRemove(id: string): void {
    loans.remove(id)
  }

  // ---- 信用卡/负债（INCR-26）----
  function onCardCreate(data: Omit<CreditCardRecord, 'id' | 'repayments'>): void {
    creditCardsStore.create(data)
  }
  function onCardRepay(payload: { id: string; amount: number; at: string; note?: string }): void {
    creditCardsStore.repay(payload.id, payload.amount, payload.at, payload.note)
  }
  function onCardPlan(payload: { id: string; planMonthly?: number }): void {
    creditCardsStore.updatePlan(payload.id, payload.planMonthly)
  }
  function onCardRemove(id: string): void {
    creditCardsStore.remove(id)
  }

  // 导入：去重 → 自动建账户 → 映射为 RewardRecord 持久化
  function onImportRecords(rows: ImportRow[], source: ImportSource): void {
    const accName = source === 'alipay' ? '支付宝' : source === 'wechat' ? '微信' : '银联'
    const accType = source === 'alipay' ? 'alipay' : source === 'wechat' ? 'wechat' : 'bank'
    accounts.ensure(accName, accType)
    const fresh = dedupe(deps.records(), rows)
    if (!fresh.length) return
    const now = Date.now()
    const newRecs: RewardRecord[] = fresh.map((r, i) => ({
      id: `imp-${now}-${i}`,
      type: r.type,
      category: r.category as RewardRecord['category'],
      amount: r.amount,
      description: r.note,
      at: r.at,
      account: accType,
      bizId: r.bizId,
    }))
    deps.saveRecords([...deps.records(), ...newRecs])
  }

  return {
    accounts, transfers, recurringRules, loans, loanRecords, accountList, creditCardsStore, creditCards,
    onCreateRule, onUpdateRule, onRemoveRule, onApplyRule, onSkipRule,
    onQuickCommit,
    onLoanCreate, onLoanSettle, onLoanRemove,
    onCardCreate, onCardRepay, onCardPlan, onCardRemove,
    onImportRecords,
  }
}
