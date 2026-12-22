import { useState, useEffect, useCallback } from 'react'
import { HandCoins, RefreshCw, Search, X, Settings as SettingsIcon, Copy, Check } from 'lucide-react'
import api from '@/api/axios'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import PageHeader from '@/components/layout/PageHeader'
import { clearSessionExpired } from '@/lib/auth'
import { cn } from '@/lib/utils'

// Septomic 2026-11-27: E-point donations sent from the mobile Donate window (Maya QR).
// Check each transfer in the Maya app (amount + reference number) before confirming.
// The API (admin/donation_*.php) checks the admin again on every call.
// Septomic 2026-12-23: a request can be for Chips (sent from the game's Chips window, Currency 1). It is checked and
// confirmed here like any other; the player then gets chips, not E-Points, and no top-up code is made.

const FILTERS = [
  { key: 'pending',   label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'redeemed',  label: 'Redeemed' },
  { key: 'rejected',  label: 'Rejected' },
  { key: 'all',       label: 'All' },
]

const STATUS = {
  0: { label: 'Pending',   cls: 'bg-amber-500/10 text-amber-700 ring-amber-500/20' },
  1: { label: 'Confirmed', cls: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/20' },
  2: { label: 'Rejected',  cls: 'bg-red-500/10 text-red-700 ring-red-500/20' },
  3: { label: 'Redeemed',  cls: 'bg-[#0071e3]/10 text-[#0071e3] ring-[#0071e3]/20' },
}

const QUICK_REASONS = [
  'No transfer found with this reference number',
  'The amount does not match the transfer',
  'This reference number was already used',
]

const CURRENCIES = [
  { key: 'all',   label: 'All' },
  { key: 'ep',    label: 'E-Points' },
  { key: 'chips', label: 'Chips' },
]

const isChips = (r) => r?.Currency === 1
const unitOf  = (r) => (isChips(r) ? 'chips' : 'E-Points')

const peso = (n) => '₱' + Number(n || 0).toLocaleString('en-US')
const num  = (n) => Number(n || 0).toLocaleString('en-US')

function errorText(err, fallback) {
  if (err?.response?.status === 401) {
    clearSessionExpired()
    window.location.hash = '#/login'
    return 'Your session expired. Please log in again.'
  }
  return err?.response?.data?.message || fallback
}

function CopyButton({ text }) {
  const [done, setDone] = useState(false)
  if (!text) return null
  return (
    <button
      type="button"
      title="Copy"
      onClick={() => { navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1200) }}
      className="ml-1 inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </button>
  )
}

export default function Donations() {
  const [filter, setFilter]           = useState('pending')
  const [currency, setCurrency]       = useState('all')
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
    return api.get('/admin/donation_list.php', { params: { status: filter, currency, search, page: pageToLoad, limit: 50 } })
      .then((res) => {
        if (!res.data.success) throw new Error(res.data.message)
        setRows((prev) => (pageToLoad === 1 ? res.data.rows : [...prev, ...res.data.rows]))
        setStats(res.data.stats)
        setConfig(res.data.config)
        setHasMore(res.data.hasMore)
        setPage(pageToLoad)
        setError('')
      })
      .catch((err) => setError(errorText(err, 'Could not load donations')))
      .finally(() => setLoading(false))
  }, [filter, currency, search])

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
  const pickCurrency = (key) => { if (key !== currency) { setLoading(true); setCurrency(key) } }

  const done = (message) => {
    setNotice(message)
    setTimeout(() => setNotice(''), 5000)
    load(1)
  }

  return (
    <div className="mx-auto max-w-6xl pb-10">
      <PageHeader
        title="Donations"
        description="Maya donations from the mobile app. Check each transfer in your Maya app, then confirm or reject."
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Pending', num(stats.pending), 'text-amber-600'],
              ['To redeem', num(stats.confirmed), 'text-emerald-600'],
              ['Redeemed', num(stats.redeemed), 'text-[#0071e3]'],
              ['Rejected', num(stats.rejected), 'text-red-600'],
              ['Confirmed total', peso(stats.amountConfirmed), 'text-foreground'],
              ['E-Points given', num(stats.epointsGiven), 'text-foreground'],
              ...(config?.chipsSupported ? [['Chips given', num(stats.chipsGiven), 'text-foreground']] : []),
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
            <span>Donations: <b className={config.enabled ? 'text-emerald-600' : 'text-red-600'}>{config.enabled ? 'OPEN' : 'CLOSED'}</b></span>
            <span>Rate: <b className="text-foreground">₱1 = {num(config.rate)} E-Points</b></span>
            <span>Amount: <b className="text-foreground">{peso(config.minAmount)} – {peso(config.maxAmount)}</b></span>
            {config.chipsSupported && (
              <span>Chips: <b className={config.chipsEnabled ? 'text-emerald-600' : 'text-red-600'}>{config.chipsEnabled ? 'OPEN' : 'CLOSED'}</b>
                {' '}· <b className="text-foreground">₱1 = {num(config.chipRate)} chips</b> · from <b className="text-foreground">{peso(config.chipMin)}</b></span>
            )}
            <span>Refreshes every 30 s</span>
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
          {config?.chipsSupported && (
            <div className="flex flex-wrap gap-1 rounded-xl bg-muted/60 p-1">
              {CURRENCIES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => pickCurrency(c.key)}
                  className={cn(
                    'h-8 rounded-lg px-3 text-[13px] font-medium transition-colors',
                    currency === c.key ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9 pr-8"
              placeholder="Account, character, reference no., #id"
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
              <HandCoins className="size-8 text-muted-foreground/40" strokeWidth={1.5} />
              <p className="text-[13px] text-muted-foreground">
                {filter === 'pending' ? 'No donations waiting. New ones show up here by themselves.' : 'Nothing here.'}
              </p>
            </div>
          )}

          {rows.map((r) => {
            const st = STATUS[r.Status] || STATUS[0]
            return (
              <Card key={r.DonationID}>
                <CardContent className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12px] text-muted-foreground">#{r.DonationID}</span>
                      <span className="text-[17px] font-semibold tracking-tight text-foreground">{peso(r.Amount)}</span>
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1', st.cls)}>{st.label}</span>
                      {config?.chipsSupported && (
                        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1',
                          isChips(r) ? 'bg-rose-500/10 text-rose-700 ring-rose-500/20' : 'bg-sky-500/10 text-sky-700 ring-sky-500/20')}>
                          {isChips(r) ? 'Chips' : 'E-Points'}
                        </span>
                      )}
                      {r.AccountConfirmed === 0 && r.Status === 0 && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">first donation</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center text-[13px] text-foreground">
                      <span className="text-muted-foreground">Ref</span>
                      <span className="ml-1.5 font-mono font-semibold tracking-wide">{r.RefNo}</span>
                      <CopyButton text={r.RefNo} />
                    </div>
                    <div className="text-[12px] text-muted-foreground">
                      {r.UserID} ({r.UserNum}) · {r.ChaName} · sent {r.DateRequest}
                    </div>
                    {r.Status !== 0 && (
                      <div className="text-[12px] text-muted-foreground">
                        {r.Status === 2 ? 'Rejected' : `${num(r.EPoints)} ${unitOf(r)}`}
                        {r.AdminUser ? ` by ${r.AdminUser}` : ''}{r.DateDecided ? ` · ${r.DateDecided}` : ''}
                        {r.Status === 3 && r.DateRedeemed ? ` · redeemed ${r.DateRedeemed}` : ''}
                        {r.Code ? <> · code <span className="font-mono">{r.Code}</span></> : null}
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
                      <Button size="sm" onClick={() => setConfirmRow(r)}>Confirm</Button>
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

      <ConfirmDialog key={'c' + (confirmRow?.DonationID ?? 0)} row={confirmRow} rate={(isChips(confirmRow) ? config?.chipRate : config?.rate) || 1} onClose={() => setConfirmRow(null)} onDone={done} />
      <RejectDialog key={'r' + (rejectRow?.DonationID ?? 0)} row={rejectRow} onClose={() => setRejectRow(null)} onDone={done} />
      <SettingsDialog key={settingsOpen ? 'open' : 'closed'} open={settingsOpen} onClose={() => setSettingsOpen(false)} onDone={done} />
    </div>
  )
}

function ConfirmDialog({ row, rate, onClose, onDone }) {
  const [ep, setEp]           = useState(() => (row ? String(Math.min(100000000, row.Amount * rate)) : ''))
  const [note, setNote]       = useState('')
  const [checked, setChecked] = useState(false)
  const [busy, setBusy]       = useState(false)
  const [error, setError]     = useState('')
  const unit = unitOf(row)   // a Chips request gives chips: no top-up code, the player redeems it in the Chips window

  const submit = async (e) => {
    e.preventDefault()
    if (!row || busy) return
    setBusy(true)
    setError('')
    try {
      const res = await api.post('/admin/donation_confirm.php', { id: row.DonationID, ep: parseInt(ep, 10), note, checkedInMaya: checked })
      onClose()
      onDone(`#${row.DonationID} confirmed. ${res.data.message || ''}`)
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
          <DialogTitle>Confirm {isChips(row) ? 'chips cash-in' : 'donation'} #{row?.DonationID}</DialogTitle>
          <DialogDescription>
            {row?.UserID} · {row?.ChaName} · sent {row?.DateRequest}
          </DialogDescription>
        </DialogHeader>
        {row && (
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted/50 p-3.5">
              <div>
                <div className="text-[11px] text-muted-foreground">Amount</div>
                <div className="text-[18px] font-semibold">{peso(row.Amount)}</div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">Reference No.</div>
                <div className="font-mono text-[15px] font-semibold">{row.RefNo}</div>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium">{isChips(row) ? 'Chips to give' : 'E-Points to give'}</label>
              <Input type="number" min="1" max="100000000" value={ep} onChange={(e) => setEp(e.target.value)} required />
              <p className="text-[11px] text-muted-foreground">Amount × rate ({num(rate)}). Change it if the transfer was different.</p>
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium">Note (optional, the player sees it)</label>
              <Input maxLength={100} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Thank you!" />
            </div>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border p-3 text-[13px]">
              <input type="checkbox" className="mt-0.5 size-4" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
              <span>I found this exact transfer in my Maya app: <b>{peso(row.Amount)}</b>, reference <b className="font-mono">{row.RefNo}</b>.</span>
            </label>
            {error && <div className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-[13px] text-destructive">{error}</div>}
            <div className="flex gap-2">
              <Button type="submit" className="flex-1" disabled={busy || !checked || !(parseInt(ep, 10) > 0)}>
                {busy ? 'Confirming…' : `Confirm ${num(parseInt(ep, 10) || 0)} ${unit}`}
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
      await api.post('/admin/donation_reject.php', { id: row.DonationID, note: reason })
      onClose()
      onDone(`#${row.DonationID} rejected. The player sees the reason in the game.`)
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
          <DialogTitle>Reject donation #{row?.DonationID}</DialogTitle>
          <DialogDescription>
            {row && <>{peso(row.Amount)} · ref <span className="font-mono">{row.RefNo}</span> · {row.UserID} / {row.ChaName}</>}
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
              {busy ? 'Rejecting…' : 'Reject'}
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
    api.get('/admin/donation_settings.php')
      .then((res) => setForm(res.data.config))
      .catch((err) => setError(errorText(err, 'Could not load the settings')))
  }, [open])

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e) => {
    e.preventDefault()
    if (!form || busy) return
    setBusy(true)
    setError('')
    try {
      await api.post('/admin/donation_settings.php', {
        ...form,
        rate: parseInt(form.rate, 10), minAmount: parseInt(form.minAmount, 10), maxAmount: parseInt(form.maxAmount, 10),
        maxPending: parseInt(form.maxPending, 10), maxPerDay: parseInt(form.maxPerDay, 10),
      })
      onClose()
      onDone('Settings saved. Players see them the next time they open Donate.')
    } catch (err) {
      setError(errorText(err, 'Not saved'))
    } finally {
      setBusy(false)
    }
  }

  const field = (key, label, type = 'number', extra = {}) => (
    <div className="space-y-1">
      <label className="text-[12px] font-medium">{label}</label>
      <Input type={type} value={form?.[key] ?? ''} onChange={(e) => set(key, e.target.value)} {...extra} />
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Donation settings</DialogTitle>
          <DialogDescription>Shown in the mobile Donate window. The QR picture comes with the mobile data patch.</DialogDescription>
        </DialogHeader>
        {!form && !error && <p className="text-[13px] text-muted-foreground">Loading…</p>}
        {form && (
          <form onSubmit={submit} className="space-y-3">
            <label className="flex items-center gap-2.5 text-[13px] font-medium">
              <input type="checkbox" className="size-4" checked={!!form.enabled} onChange={(e) => set('enabled', e.target.checked)} />
              Donations open (players can submit)
            </label>
            <div className="grid grid-cols-2 gap-3">
              {field('rate', 'E-Points per ₱1', 'number', { min: 1, max: 100000, required: true })}
              {field('maxPending', 'Pending per account', 'number', { min: 1, max: 20, required: true })}
              {field('minAmount', 'Minimum (₱)', 'number', { min: 1, required: true })}
              {field('maxAmount', 'Maximum (₱)', 'number', { min: 1, max: 1000000, required: true })}
              {field('maxPerDay', 'Requests per day', 'number', { min: 1, max: 100, required: true })}
            </div>
            {field('payName', 'Maya name shown (optional)', 'text', { maxLength: 48 })}
            {field('payNumber', 'Maya number shown (optional - the QR already shows the masked number)', 'text', { maxLength: 24 })}
            {field('notice', 'Notice shown (optional)', 'text', { maxLength: 200 })}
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
