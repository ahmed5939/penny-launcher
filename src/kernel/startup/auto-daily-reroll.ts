import { recordAutomationHistory } from './automation-history'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import { ElectronAPIEventKeys } from '../../config/constants/main-process'
import {
  dueDay,
  updateDueDay,
  normalizeDailyPreferences,
  isDailyRerollQuest,
  selectDailyQuest,
} from '../../features/daily-reroll/policy'
import type {
  DailyRerollData,
  DailyRerollStatus,
} from '../../features/daily-reroll/policy'
import { Authentication } from '../core/authentication'
import { ItemDatabase } from '../core/item-database'
import { AccountsManager } from './accounts'
import { DataDirectory } from './data-directory'
import { MainWindow } from './windows/main'
import { RuntimeLog } from '../runtime-log'
import {
  getQueryProfile,
  setClientQuestLogin,
  setFortRerollDailyQuest,
} from '../../services/endpoints/mcp'

const preferences = z
  .object({
    enabled: z.boolean(),
    updateQuests: z.boolean().optional(),
    keep: z
      .array(
        z
          .string()
          .max(200)
          .regex(/^quest:daily/i),
      )
      .max(500),
  })
  .strict()
const configSchema = preferences.extend({
  updatedDay: z.string().optional(),
  updateRetryAt: z.number().optional(),
  lastUpdateActivity: z.string().optional(),
  lastUpdateResult: z.string().optional(),
  checkedDay: z.string().optional(),
  attemptedDay: z.string().optional(),
  retryAt: z.number().optional(),
  lastActivity: z.string().optional(),
  lastResult: z.string().optional(),
})

export class AutoDailyReroll {
  private static timer: ReturnType<typeof setInterval> | undefined
  private static running = false
  private static pendingTick = false
  private static writes: Promise<unknown> = Promise.resolve()

  private static notifyQuestsUpdated(accountId: string) {
    try {
      const window = MainWindow.instance
      if (
        !window?.webContents ||
        window.isDestroyed?.() ||
        window.webContents.isDestroyed?.()
      ) {
        return
      }
      window.webContents.send(ElectronAPIEventKeys.QuestsUpdatedNotification, {
        accountId,
      })
    } catch {
      /* Renderer delivery failures must never fail the background automation. */
    }
  }

  private static runTick() {
    return this.tick().catch(() => {
      RuntimeLog.error(
        'auto-daily-reroll',
        new Error(
          'Daily reroll cycle failed; check settings and account sign-in.',
        ),
      )
    })
  }

  private static get file() {
    return path.join(
      DataDirectory.getDataDirectoryPath(),
      'auto-daily-reroll.json',
    )
  }

  private static async read(): Promise<DailyRerollData> {
    try {
      const data = z
        .record(configSchema)
        .parse(JSON.parse(await readFile(this.file, 'utf8')))
      for (const config of Object.values(data)) {
        config.updateQuests = config.enabled || config.updateQuests === true
      }
      return data
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
      throw new Error(
        'Could not read daily reroll settings; no quests were changed.',
      )
    }
  }

  private static change(edit: (data: DailyRerollData) => void) {
    const operation = this.writes.then(async () => {
      const data = await this.read()
      edit(data)
      await mkdir(path.dirname(this.file), { recursive: true })
      await writeFile(`${this.file}.tmp`, JSON.stringify(data, null, 2), 'utf8')
      await rename(`${this.file}.tmp`, this.file)
      return data
    })
    this.writes = operation.catch(() => {})
    return operation
  }

  static async status(): Promise<DailyRerollStatus> {
    await this.writes
    let questDataUnavailable = false
    const [accounts, database] = await Promise.all([
      this.read(),
      ItemDatabase.snapshot().catch(() => {
        questDataUnavailable = true
        return { records: {} }
      }),
    ])
    return {
      accounts,
      questDataUnavailable,
      quests: Object.entries(database.records)
        .filter(
          ([id, definition]) =>
            isDailyRerollQuest(id) && definition.objectives.length > 0,
        )
        .map(([templateId, definition]) => ({
          templateId,
          name: definition.name,
          description: definition.description,
          objectives: definition.objectives.map(({ description, count }) => ({
            description,
            count,
          })),
          rewards: definition.rewards,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }
  }

  static async update(accountId: string, value: unknown) {
    if (!AccountsManager.getAccountById(accountId))
      throw new Error('Account not found')
    const settings = preferences.parse(value)
    const keep = [...new Set(settings.keep.map((id) => id.toLowerCase()))]
    await this.change((data) => {
      const previous = data[accountId]
      const normalized = normalizeDailyPreferences({ ...previous, ...settings })
      const nextKeepSet = new Set(keep)
      const unkept =
        previous?.keep.some((id) => !nextKeepSet.has(id.toLowerCase())) ?? false
      const enabledReroll = !previous?.enabled && normalized.enabled
      const enabledUpdate =
        !(previous?.updateQuests || previous?.enabled) &&
        Boolean(normalized.updateQuests)
      const resetRerollCheck = unkept || enabledReroll

      data[accountId] = {
        ...previous,
        ...settings,
        ...normalized,
        keep,
        ...(enabledUpdate || resetRerollCheck
          ? { updateRetryAt: undefined }
          : {}),
        ...(resetRerollCheck
          ? { checkedDay: undefined, retryAt: undefined }
          : {}),
      }
    })
    const shouldRun = Boolean(settings.updateQuests || settings.enabled)
    const wasRunning = this.running
    const wasStarted = Boolean(this.timer)
    this.start()
    if (shouldRun) {
      if (wasRunning || this.running) {
        if (wasStarted || wasRunning) this.pendingTick = true
      } else if (wasStarted) {
        void this.runTick()
      }
    }
    return this.status()
  }

  static start() {
    if (this.timer) return
    const tick = () => {
      void this.runTick()
    }
    this.timer = setInterval(tick, 60_000)
    this.timer.unref()
    tick()
  }

  static tick() {
    if (this.running) return Promise.resolve()
    this.running = true
    const run = (async () => {
      try {
        await this.executeTick()
      } finally {
        this.running = false
        if (this.pendingTick) {
          this.pendingTick = false
          void this.runTick()
        }
      }
    })()
    return run
  }

  private static async executeTick() {
    await this.writes
    for (const accountId of Object.keys(await this.read())) {
      if (!AccountsManager.getAccountById(accountId)) continue
      const current = (await this.read())[accountId]
      if (!current) continue
      const updateDay = updateDueDay(current, new Date())
      if (updateDay) await this.refreshQuests(accountId, updateDay)
      const latest = (await this.read())[accountId]
      const day = latest ? dueDay(latest, new Date()) : null
      if (day && AccountsManager.getAccountById(accountId))
        await this.run(accountId, day)
    }
  }

  private static async refreshQuests(accountId: string, day: string) {
    try {
      await this.writes
      const config = (await this.read())[accountId]
      const account = AccountsManager.getAccountById(accountId)
      if (!account || !config || updateDueDay(config, new Date()) !== day)
        return
      const accessToken = await Authentication.verifyAccessToken(account)
      if (!accessToken) throw new Error('Authentication failed')
      await this.writes
      const latest = (await this.read())[accountId]
      if (
        !latest ||
        updateDueDay(latest, new Date()) !== day ||
        !AccountsManager.getAccountById(accountId)
      )
        return
      const result = await setClientQuestLogin({ accountId, accessToken })
      if (
        !result.data ||
        'errorCode' in result.data ||
        !('profileChanges' in result.data) ||
        !Array.isArray(result.data.profileChanges)
      ) {
        throw new Error('Quest update not confirmed')
      }
      recordAutomationHistory({ accountId, source: 'Daily quest update', description: 'Daily quests updated', outcome: 'success' })
      await this.change((data) => {
        if (!data[accountId]) return
        Object.assign(data[accountId], {
          updatedDay: day,
          updateRetryAt: undefined,
          lastUpdateActivity: new Date().toISOString(),
          lastUpdateResult: 'Daily quests updated.',
        })
      })
      this.notifyQuestsUpdated(accountId)
    } catch (error) {
      RuntimeLog.error('auto-daily-reroll:update-quests', error)
      recordAutomationHistory({ accountId, source: 'Daily quest update', description: 'Could not update daily quests. Retrying in 15 minutes.', outcome: 'error' })
      await this.change((data) => {
        if (!data[accountId]) return
        Object.assign(data[accountId], {
          updateRetryAt: Date.now() + 15 * 60_000,
          lastUpdateActivity: new Date().toISOString(),
          lastUpdateResult:
            'Could not update daily quests. Retrying in 15 minutes; reroll waits for a successful update.',
        })
      })
    }
  }

  private static async run(accountId: string, day: string) {
    let attempted = false
    const record = (message: string, done: boolean) => {
      recordAutomationHistory({ accountId, source: 'Auto daily reroll', description: message, outcome: message.startsWith('Rerolled ') ? 'success' : 'info' })
      return this.change((data) => {
        if (!data[accountId]) return
        Object.assign(data[accountId], {
          lastResult: message,
          lastActivity: new Date().toISOString(),
          ...(done
            ? { checkedDay: day, retryAt: undefined }
            : { retryAt: Date.now() + 15 * 60_000 }),
        })
      })
    }
    try {
      await this.writes
      const initial = (await this.read())[accountId]
      if (
        !initial ||
        initial.updatedDay !== day ||
        dueDay(initial, new Date()) !== day
      )
        return
      const account = AccountsManager.getAccountById(accountId)
      if (!account) return
      const accessToken = await Authentication.verifyAccessToken(account)
      if (!accessToken) throw new Error('Authentication failed')
      await this.writes
      const refreshed = (await this.read())[accountId]
      if (
        !refreshed ||
        dueDay(refreshed, new Date()) !== day ||
        !AccountsManager.getAccountById(accountId)
      )
        return
      const auth = { accountId, accessToken }
      const response = await getQueryProfile(auth)
      const profile = response.data.profileChanges?.find(
        (change) => change.profile,
      )?.profile
      if (!profile?.items) throw new Error('Campaign profile missing')
      const remaining =
        profile.stats?.attributes?.quest_manager?.dailyQuestRerolls
      if (remaining === 0) {
        await record('Daily reroll already used.', true)
        return
      }
      if (typeof remaining !== 'number' || remaining < 1)
        throw new Error('Reroll allowance unavailable')
      const database = await ItemDatabase.snapshot()
      if (
        !Object.keys(database.records).some((id) =>
          id.startsWith('quest:daily'),
        )
      )
        throw new Error('Quest data unavailable')
      // Re-read preferences after authentication/network work, including disable.
      await this.writes
      const config = (await this.read())[accountId]
      if (
        !config ||
        dueDay(config, new Date()) !== day ||
        !AccountsManager.getAccountById(accountId)
      )
        return
      const selected = selectDailyQuest(
        profile.items,
        database.records,
        config.keep,
      )
      if (!selected) {
        const keepSet = new Set(config.keep.map((id) => id.toLowerCase()))
        const dailySummary = Object.values(profile.items)
          .filter((item) => isDailyRerollQuest(item.templateId))
          .map((item) => {
            const template = item.templateId.toLowerCase()
            const attrs = (item.attributes ?? {}) as Record<string, unknown>
            const def = database.records[template]
            const completions = Object.fromEntries(
              Object.entries(attrs).filter(([k]) => k.startsWith('completion_')),
            )
            return {
              template,
              state: attrs.quest_state,
              kept: keepSet.has(template),
              hasDef: Boolean(def?.objectives.length),
              objectives: def?.objectives.map((o) => ({
                backendName: o.backendName,
                count: o.count,
              })),
              completions,
            }
          })
        RuntimeLog.info('auto-daily-reroll:no-eligible', JSON.stringify(dailySummary))
        await record(
          'No eligible daily quest: kept, over 50% complete, or missing objective data.',
          true,
        )
        return
      }
      // Persist intent before contacting Epic. A crash or ambiguous response must
      // never spend a second reroll after restart or a settings toggle.
      let reserved = false
      await this.change((data) => {
        const current = data[accountId]
        if (
          !current ||
          dueDay(current, new Date()) !== day ||
          JSON.stringify(current.keep) !== JSON.stringify(config.keep)
        )
          return
        current.attemptedDay = day
        current.lastActivity = new Date().toISOString()
        current.lastResult =
          'Reroll submitted; confirmation pending. Will not retry today.'
        reserved = true
      })
      if (!reserved) return
      attempted = true
      const result = await setFortRerollDailyQuest({
        ...auth,
        questId: selected.itemId,
      })
      const notifications = result.data?.notifications as unknown
      const confirmed =
        !('errorCode' in result.data) &&
        Array.isArray(notifications) &&
        notifications.some((n) => n?.type === 'dailyQuestReroll')
      await record(
        confirmed
          ? `Rerolled ${selected.name}.`
          : 'Epic did not confirm the reroll. Check your quests; no retry today.',
        true,
      )
      if (confirmed) this.notifyQuestsUpdated(accountId)
    } catch (error) {
      RuntimeLog.error('auto-daily-reroll:reroll', error)
      await record(
        attempted
          ? 'Reroll outcome unknown. Check your quests; no retry today.'
          : 'Could not refresh account or quest data. Retrying in 15 minutes.',
        attempted,
      )
    }
  }
}
