import { useState, useEffect, useCallback } from 'react'
import { Coins, RefreshCw, Search, X, Settings as SettingsIcon } from 'lucide-react'
import api from '@/api/axios'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import PageHeader from '@/components/layout/PageHeader'
import { clearSessionExpired } from '@/lib/auth'
import { cn } from '@/lib/utils'

// Septomic 2026-12-23: Chips, the game's side-game currency - the cash-out requests sent from the game's Chips window.
// A request's chips have already left the player's account. Confirm sends the reward item to the character's Mail;
// Reject gives the chips back. Cash-IN requests are on the Donations page (marked "Chips" there).
// The API (admin/chip_*.php) checks the admin again on every call.

const FILTERS = [
  { key: 'pending',   label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'rejected',  label: 'Rejected' },
  { key: 'all',       label: 'All' },
]

const STATUS = {
  0: { label: 'Pending',   cls: 'bg-amber-500/10 text-amber-700 ring-amber-500/20' },
  1: { label: 'Confirmed', cls: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/20' },
  2: { label: 'Rejected',  cls: 'bg-red-500/10 text-red-700 ring-red-500/20' },
}

const QUICK_REASONS = [
  'Asked by mistake',
  'Cash out is closed for now, try again later',
  'This account is under review',
]

const num = (n) => Number(n || 0).toLocaleString('en-US')

function errorText(err, fallback) {
  if (err?.response?.status === 401) {
    clearSessionExpired()
    window.location.hash = '#/login'
    return 'Your session expired. Please log in again.'
  }
  return err?.response?.data?.message || fallback
}

export default function Chips() {
  const [filter, setFilter]           = useState('pending')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch]           = useState('')
  const [rows, setRows]               = useState([])
  const [stats, setStats]             = useState(null)
  const [config, setConfig]           = useState(null)
  const [page, setPage]               = useState(1)
  const [hasMore, setHasMore]         = useState(false)
  const [loading, setLoading]         = useState(true)
  const [error, setError]             = useState('')
  const [notice, setNotice]           = useState('')

  const [confirmRow, setConfirmRow]   = useState(null)
  const [rejectRow, setRejectRow]     = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const anyDialog = !!(confirmRow || rejectRow || settingsOpen)

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 400)
    return () => clearTimeout(t)
  }, [searchInput])

  // the request sets no state itself; its result is applied in the promise callbacks
  const load = useCallback((pageToLoad = 1) => {
    return api.get('/admin/chip_cashout_list.php', { params: { status: filter, search, page: pageToLoad, limit: 50 } })
      .then((res) => {
        if (!res.data.success) throw new Error(res.data.message)
        setRows((prev) => (pageToLoad === 1 ? res.data.rows : [...prev, ...res.data.rows]))
        setStats(res.data.stats)
        setConfig(res.data.config)
        setHasMore(res.data.hasMore)
        setPage(pageToLoad)
        setError('')
      })
      .catch((err) => setError(errorText(err, 'Could not load the cash-outs')))
      .finally(() => setLoading(false))
  }, [filter, search])

  useEffect(() => {
    const t = setTimeout(() => load(1), 0)   // the first page, again when the filter / search changes
    return () => clearTimeout(t)
  }, [load])

  // new requests appear by themselves (not while a dialog is open)
  useEffect(() => {
    if (anyDialog) return undefined
    const t = setInterval(() => load(1), 30000)
    return () => clearInterval(t)
  }, [load, anyDialog])

  const reload = (pageToLoad = 1) => { setLoading(true); load(pageToLoad) }
  const pickFilter = (key) => { if (key !== filter) { setLoading(true); setFilter(key) } }

  const done = (message) => {
    setNotice(message)
    setTimeout(() => setNotice(''), 5000)
    load(1)
  }

  const itemText = config?.itemSet ? `item ${config.itemMid} / ${config.itemSid} × ${num(config.itemNum)}` : null

  return (
    <div className="mx-auto max-w-6xl pb-10">
      <PageHeader
        title="Chips"
        description="Cash-out requests from the game's Chips window. The chips have already left the player's account: confirm to send the reward item by Mail, or reject to give the chips back."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => reload(1)} disabled={loading}>
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} /> <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
              <SettingsIcon className="size-3.5" /> <span className="hidden sm:inline">Settings</span>
            </Button>
          </>
        }
      />

      <div className="space-y-5 px-4 sm:px-6 md:px-8">
        {/* totals */}
        {stats && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              ['Pending', num(stats.pending), 'text-amber-600'],
              ['Chips waiting', num(stats.chipsPending), 'text-amber-600'],
              ['Confirmed', num(stats.confirmed), 'text-emerald-600'],
              ['Chips cashed out', num(stats.chipsConfirmed), 'text-foreground'],
              ['Rejected', num(stats.rejected), 'text-red-600'],
            ].map(([label, value, cls]) => (
              <Card key={label}>
                <CardContent className="px-4 py-3">
                  <div className="text-[11px] font-medium text-muted-foreground">{label}</div>
                  <div className={cn('mt-0.5 text-[18px] font-semibold tracking-tight', cls)}>{value}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {config && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
            <span>Cash out: <b className={config.enabled && config.itemSet ? 'text-emerald-600' : 'text-red-600'}>
              {!config.itemSet ? 'OFF (reward item not set)' : config.enabled ? 'OPEN' : 'CLOSED'}</b></span>
            <span>Least: <b className="text-foreground">{num(config.min)} chips</b></span>
            <span>Reward: <b className="text-foreground">{itemText || 'not set'}</b></span>
            <span>Refreshes every 30 s</span>
          </div>
        )}
        {config && !config.itemSet && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-800">
            The reward item is not set, so players cannot ask for a cash-out yet. Set its MID and SID in Settings when the item exists.
          </div>
        )}

        {/* filter + search */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1 rounded-xl bg-muted/60 p-1">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => pickFilter(f.key)}
                className={cn(
                  'h-8 rounded-lg px-3 text-[13px] font-medium transition-colors',
                  filter === f.key ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {f.label}
                {f.key === 'pending' && stats?.pending > 0 && (
                  <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-[11px] text-white">{stats.pending}</span>
                )}
              </button>
            ))}
          </div>
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9 pr-8"
              placeholder="Account, character, #id"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            {searchInput && (
              <button type="button" onClick={() => setSearchInput('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                <X className="size-4" />
              </button>
            )}
          </div>
        </div>

        {notice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-medium text-emerald-700">{notice}</div>
        )}
        {error && (
          <div className="rounded-lg border border-destructive/20 bg-destructive/10 px-3.5 py-2.5 text-[13px] text-destructive">{error}</div>
        )}

        {/* the list */}
        <div className="space-y-2.5">
          {!loading && rows.length === 0 && !error && (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-14 text-center">
              <Coins className="size-8 text-muted-foreground/40" strokeWidth={1.5} />
              <p className="text-[13px] text-muted-foreground">
                {filter === 'pending' ? 'No cash-outs waiting. New ones show up here by themselves.' : 'Nothing here.'}
              </p>
            </div>
          )}

          {rows.map((r) => {
            const st = STATUS[r.Status] || STATUS[0]
            return (
              <Card key={r.CashOutID}>
                <CardContent className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12px] text-muted-foreground">#{r.CashOutID}</span>
                      <span className="text-[17px] font-semibold tracking-tight text-foreground">{num(r.Chips)} chips</span>
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1', st.cls)}>{st.label}</span>
                      {r.AccountConfirmed === 0 && r.Status === 0 && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">first cash-out</span>
                      )}
                    </div>
                    <div className="text-[12px] text-muted-foreground">
                      {r.UserID} ({r.UserNum}) · {r.ChaName} · asked {r.DateRequest}
                    </div>
                    <div className="text-[12px] text-muted-foreground">
                      Chips on the account now: <b className="text-foreground">{num(r.ChipsNow)}</b>
                    </div>
                    {r.Status !== 0 && (
                      <div className="text-[12px] text-muted-foreground">
                        {r.Status === 1 ? `Reward sent: item ${r.ItemMID} / ${r.ItemSID} × ${num(r.ItemNum)}` : 'Chips given back'}
                        {r.AdminUser ? ` by ${r.AdminUser}` : ''}{r.DateDecided ? ` · ${r.DateDecided}` : ''}
                      </div>
                    )}
                    {r.AdminNote && (
                      <div className={cn('text-[12px]', r.Status === 2 ? 'text-red-600' : 'text-muted-foreground')}>
                        {r.Status === 2 ? 'Reason: ' : 'Note: '}{r.AdminNote}
                      </div>
                    )}
                  </div>

                  {r.Status === 0 && (
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" onClick={() => setConfirmRow(r)} disabled={!config?.itemSet}>Confirm</Button>
                      <Button size="sm" variant="destructive" onClick={() => setRejectRow(r)}>Reject</Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}

          {hasMore && (
            <div className="flex justify-center pt-2">
              <Button variant="outline" size="sm" onClick={() => reload(page + 1)} disabled={loading}>Load more</Button>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog key={'c' + (confirmRow?.CashOutID ?? 0)} row={confirmRow} itemText={itemText} onClose={() => setConfirmRow(null)} onDone={done} />
      <RejectDialog key={'r' + (rejectRow?.CashOutID ?? 0)} row={rejectRow} onClose={() => setRejectRow(null)} onDone={done} />
      <SettingsDialog key={settingsOpen ? 'open' : 'closed'} open={settingsOpen} onClose={() => setSettingsOpen(false)} onDone={done} />
    </div>
  )
}

function ConfirmDialog({ row, itemText, onClose, onDone }) {
  const [note, setNote]   = useState('')
  const [busy, setBusy]   = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    if (!row || busy) return
    setBusy(true)
    setError('')
    try {
      const res = await api.post('/admin/chip_cashout_confirm.php', { id: row.CashOutID, note })
      onClose()
      onDone(`#${row.CashOutID} confirmed. ${res.data.message || ''}`)
    } catch (err) {
      setError(errorText(err, 'Not confirmed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={!!row} onOpenChange={(o) => { if (!o && !busy) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirm cash-out #{row?.CashOutID}</DialogTitle>
          <DialogDescription>
            {row?.UserID} · {row?.ChaName} · asked {row?.DateRequest}
          </DialogDescription>
        </DialogHeader>
        {row && (
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted/50 p-3.5">
              <div>
                <div className="text-[11px] text-muted-foreground">Chips cashed out</div>
                <div className="text-[18px] font-semibold">{num(row.Chips)}</div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">Reward sent by Mail</div>
                <div className="text-[15px] font-semibold">{itemText || 'not set'}</div>
              </div>
            </div>
            <p className="text-[12px] text-muted-foreground">
              The reward goes to <b className="text-foreground">{row.ChaName}</b>'s Mail in the game. This cannot be undone here.
            </p>
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium">Note (optional, the player sees it)</label>
              <Input maxLength={100} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Enjoy!" />
            </div>
            {error && <div className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-[13px] text-destructive">{error}</div>}
            <div className="flex gap-2">
              <Button type="submit" className="flex-1" disabled={busy || !itemText}>
                {busy ? 'Confirming…' : 'Confirm and send the reward'}
              </Button>
              <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={busy}>Cancel</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function RejectDialog({ row, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy]     = useState(false)
  const [error, setError]   = useState('')

  const submit = async (e) => {
    e.preventDefault()
    if (!row || busy) return
    setBusy(true)
    setError('')
    try {
      await api.post('/admin/chip_cashout_reject.php', { id: row.CashOutID, note: reason })
      onClose()
      onDone(`#${row.CashOutID} rejected. The chips are back on the player's account.`)
    } catch (err) {
      setError(errorText(err, 'Not rejected'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={!!row} onOpenChange={(o) => { if (!o && !busy) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reject cash-out #{row?.CashOutID}</DialogTitle>
          <DialogDescription>
            {row && <>{num(row.Chips)} chips · {row.UserID} / {row.ChaName}. The chips go back to the account.</>}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[13px] font-medium">Reason (required, the player sees it)</label>
            <Input maxLength={100} value={reason} onChange={(e) => setReason(e.target.value)} required />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {QUICK_REASONS.map((q) => (
                <button key={q} type="button" onClick={() => setReason(q)}
                  className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground">
                  {q}
                </button>
              ))}
            </div>
          </div>
          {error && <div className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-[13px] text-destructive">{error}</div>}
          <div className="flex gap-2">
            <Button type="submit" variant="destructive" className="flex-1" disabled={busy || !reason.trim()}>
              {busy ? 'Rejecting…' : 'Reject and give the chips back'}
            </Button>
            <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={busy}>Cancel</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function SettingsDialog({ open, onClose, onDone }) {
  const [form, setForm]   = useState(null)
  const [busy, setBusy]   = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    api.get('/admin/chip_settings.php')
      .then((res) => setForm(res.data.config))
      .catch((err) => setError(errorText(err, 'Could not load the settings')))
  }, [open])

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e) => {
    e.preventDefault()
    if (!form || busy) return
    const itemEmpty = String(form.itemMid ?? '') === '' && String(form.itemSid ?? '') === ''
    if (!itemEmpty && (String(form.itemMid ?? '') === '' || String(form.itemSid ?? '') === '')) {
      setError('Fill both the item MID and SID, or leave both empty.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.post('/admin/chip_settings.php', {
        cashInEnabled: !!form.cashInEnabled,
        chipRate: parseInt(form.chipRate, 10), chipMin: parseInt(form.chipMin, 10),
        cashOutEnabled: !!form.cashOutEnabled,
        cashOutMin: parseInt(form.cashOutMin, 10),
        itemMid: itemEmpty ? '' : parseInt(form.itemMid, 10), itemSid: itemEmpty ? '' : parseInt(form.itemSid, 10),
        itemNum: parseInt(form.itemNum, 10) || 1,
      })
      onClose()
      onDone('Settings saved. The game picks them up within a minute.')
    } catch (err) {
      setError(errorText(err, 'Not saved'))
    } finally {
      setBusy(false)
    }
  }

  const field = (key, label, extra = {}) => (
    <div className="space-y-1">
      <label className="text-[12px] font-medium">{label}</label>
      <Input type="number" value={form?.[key] ?? ''} onChange={(e) => set(key, e.target.value)} {...extra} />
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Chips settings</DialogTitle>
          <DialogDescription>Used by the game's Chips window. The game reads them again every minute.</DialogDescription>
        </DialogHeader>
        {!form && !error && <p className="text-[13px] text-muted-foreground">Loading…</p>}
        {form && (
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-3">
              <div className="text-[13px] font-semibold">Cash in (chips into an account)</div>
              <label className="flex items-center gap-2.5 text-[13px] font-medium">
                <input type="checkbox" className="size-4" checked={!!form.cashInEnabled} onChange={(e) => set('cashInEnabled', e.target.checked)} />
                Cash in open (players can send a request)
              </label>
              <div className="grid grid-cols-2 gap-3">
                {field('chipRate', 'Chips per ₱1', { min: 1, max: 100000, required: true })}
                {field('chipMin', 'Least amount (₱)', { min: 1, max: 1000000, required: true })}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Requests are checked on the Donations page, marked "Chips". The most a request may be is the donations' own maximum (₱{num(form.maxAmount)}).
              </p>
            </div>
            <div className="space-y-3 border-t border-border pt-4">
              <div className="text-[13px] font-semibold">Cash out (chips for the reward item)</div>
              <label className="flex items-center gap-2.5 text-[13px] font-medium">
                <input type="checkbox" className="size-4" checked={!!form.cashOutEnabled} onChange={(e) => set('cashOutEnabled', e.target.checked)} />
                Cash out open (players can send a request)
              </label>
              <div className="grid grid-cols-2 gap-3">
                {field('cashOutMin', 'Least chips', { min: 1, max: 1000000000, required: true })}
                {field('itemNum', 'Item count', { min: 1, max: 9999, required: true })}
                {field('itemMid', 'Reward item MID', { min: 0, max: 65534 })}
                {field('itemSid', 'Reward item SID', { min: 0, max: 65534 })}
              </div>
              <p className="text-[11px] text-muted-foreground">
                One reward per cash-out, whatever the amount. Leave MID and SID empty while the item does not exist yet: players then see "Not available yet" and cannot send chips.
              </p>
            </div>
            {error && <div className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-[13px] text-destructive">{error}</div>}
            <div className="flex gap-2 pt-1">
              <Button type="submit" className="flex-1" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
              <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={busy}>Cancel</Button>
            </div>
          </form>
        )}
        {!form && error && <div className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-[13px] text-destructive">{error}</div>}
      </DialogContent>
    </Dialog>
  )
}
