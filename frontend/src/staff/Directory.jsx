import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Download, Users, RefreshCw, MapPin } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { createUser, updateUserDetails, updateUserRole, resetPassword, deleteUser } from '../api/authClient'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../design-system/primitives/Dialog'
import { useFeed, list, csv, message } from './useStaff'
import { SearchBox, Panel, FeedState } from './Workspace'

const roles = ['asha', 'patient', 'admin']
export default function Directory() {
  const { l } = useLanguage()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [search, find] = useState('')
  const role = params.get('role') || ''
  const [area, select] = useState('')
  const [visible, more] = useState(20)
  const [dialog, open] = useState(params.has('new') ? { mode: 'create' } : null)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const directory = useFeed('/admin/users')
  const all = list(directory)
  const filtered = all.filter(
    (u) =>
      (!role || u.role === role) &&
      (!area || u.village === area) &&
      [u.name, u.phone, u.village, u.assigned_phc, u.worker_id]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  const titles = {
    create: l('खाता बनाएँ', 'Add account'),
    edit: l('बदलें', 'Edit profile'),
    role: l('भूमिका बदलें', 'Change role'),
    reset: l('पासवर्ड बदलें', 'Reset password'),
    delete: l('खाता हटाएँ', 'Delete account'),
  }
  const { mode, record: r = {} } = dialog || {}
  function close() {
    open(null)
    fail('')
    if (params.has('new')) setParams({ tab: 'users' }, { replace: true })
  }
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const values = Object.fromEntries(new FormData(e.target))
    for (const key of Object.keys(values))
      if (!['password', 'confirm'].includes(key)) values[key] = values[key].trim()
    if (['create', 'edit'].includes(mode) && (!values.name || !values.phone))
      return fail(l('नाम और फ़ोन आवश्यक हैं', 'Name and phone are required'))
    if (values.password && values.password.trim().length < 6) return fail('Use at least six characters.')
    if (mode === 'reset' && values.confirm !== values.password)
      return fail(l('पासवर्ड मेल नहीं खाते', 'Passwords do not match'))
    setBusy(true)
    fail('')
    try {
      if (mode === 'create') await createUser(values)
      if (mode === 'edit') await updateUserDetails(r.id, values)
      if (mode === 'role') await updateUserRole(r.id, values.role)
      if (mode === 'reset') await resetPassword(r.phone, values.password)
      if (mode === 'delete') await deleteUser(r.id)
      close()
      toast.success(l('खाता अपडेट हुआ', 'Account updated'))
      await directory.reload()
    } catch (e) {
      fail(message(e, l('बदलाव सहेजे नहीं गए।', 'Changes could not be saved.')))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel
      title={l('खाते', 'Account directory')}
      icon={Users}
      aside={
        <button className="st-btn primary" onClick={() => open({ mode: 'create' })}>
          <Plus />
          {titles.create}
        </button>
      }
    >
      <div className="st-filters">
        <SearchBox label={l('नाम, फ़ोन या केंद्र', 'Name, phone or PHC')} value={search} set={find} />
        <select
          aria-label="Role"
          value={role}
          onChange={(e) => setParams({ tab: 'users', role: e.target.value })}
        >
          <option value="">{l('सभी भूमिकाएँ', 'All roles')}</option>
          {roles.map((k) => (
            <option value={k} key={k}>
              {k.toUpperCase()}
            </option>
          ))}
        </select>
        <select aria-label="Village" value={area} onChange={(e) => select(e.target.value)}>
          <option value="">{l('सभी गाँव', 'All villages')}</option>
          {[...new Set(all.map((r) => r.village).filter(Boolean))].sort().map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      <div className="st-between">
        <small>
          {filtered.length} / {all.length} {l('खाते', 'accounts')}
        </small>
        <div className="st-line">
          <button className="st-btn" aria-label="Refresh accounts" onClick={directory.reload}>
            <RefreshCw />
          </button>
          <button
            className="st-btn"
            disabled={!filtered.length}
            onClick={() =>
              csv('accounts', [
                ['ID', 'Name', 'Role', 'Village', 'PHC'],
                ...filtered.map((u) => [u.id, u.name, u.role, u.village, u.assigned_phc]),
              ])
            }
          >
            <Download />
            CSV
          </button>
        </div>
      </div>
      <FeedState feed={directory} empty={!filtered.length}>
        {l('कोई खाता नहीं मिला।', 'No matching accounts.')}
      </FeedState>
      {filtered.slice(0, visible).map((u) => (
        <article className="st-item" key={u.id}>
          <div className="st-between">
            <strong>
              {u.name} {user.id === u.id && '· ' + l('आप', 'You')}
            </strong>
            <span className="st-tag">{u.role.toUpperCase()}</span>
          </div>
          <small>
            {u.phone} · <MapPin />
            {u.village || '—'} {u.assigned_phc} {u.worker_id}
          </small>
          <div className="st-line">
            {(user.id === u.id ? ['edit'] : ['edit', 'role', 'reset', 'delete']).map((k) => (
              <button
                key={k}
                className={'st-btn ' + (k === 'delete' ? 'danger' : '')}
                onClick={() => open({ mode: k, record: u })}
              >
                {titles[k]}
              </button>
            ))}
          </div>
        </article>
      ))}
      {filtered.length > visible && (
        <button className="st-btn" onClick={() => more(visible + 20)}>
          Show more
        </button>
      )}
      <Dialog
        open={!!dialog}
        onOpenChange={(state) => {
          if (!state && !busy) close()
        }}
      >
        <DialogContent className="staff st-dialog">
          <DialogTitle>{titles[mode]}</DialogTitle>
          <DialogDescription>
            {r.name ? r.name + ' · ' + r.phone : l('नए खाते का विवरण', 'New account details')}
          </DialogDescription>
          <form className="st-stack" onSubmit={submit} key={mode}>
            {['edit', 'create'].includes(mode) && (
              <>
                <label>
                  {l('नाम', 'Name')}
                  <input name="name" autoComplete="off" maxLength={150} required defaultValue={r.name} />
                </label>
                <label>
                  {l('फ़ोन', 'Phone')}
                  <input
                    name="phone"
                    type="tel"
                    autoComplete="off"
                    required
                    maxLength={50}
                    defaultValue={r.phone}
                  />
                </label>
                <label>
                  {l('गाँव', 'Village')}
                  <input name="village" maxLength={150} defaultValue={r.village} />
                </label>
                {mode === 'edit' && (
                  <div className="st-grid">
                    {[
                      ['district', 'District'],
                      ['assigned_phc', 'Assigned PHC'],
                      ['worker_id', 'Worker ID'],
                    ].map(([k, v]) => (
                      <label key={k}>
                        {v}
                        <input name={k} defaultValue={r[k] || ''} maxLength={100} />
                      </label>
                    ))}
                  </div>
                )}
              </>
            )}
            {['create', 'role'].includes(mode) && (
              <label>
                {l('भूमिका', 'Role')}
                <select name="role" required defaultValue={mode === 'role' ? '' : 'asha'}>
                  {mode === 'role' && <option value="">Choose a new role</option>}
                  {roles
                    .filter((k) => k !== r.role)
                    .map((k) => (
                      <option key={k} value={k}>
                        {k.toUpperCase()}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {['create', 'reset'].includes(mode) && (
              <label>
                {l('नया पासवर्ड', 'New password')}
                <input type="password" autoComplete="new-password" name="password" required minLength={6} />
              </label>
            )}
            {mode === 'reset' && (
              <label>
                {l('पासवर्ड पुष्टि', 'Confirm password')}
                <input type="password" autoComplete="new-password" name="confirm" required />
              </label>
            )}
            {mode === 'delete' && (
              <p>{l('यह खाता स्थायी रूप से हट जाएगा।', 'This permanently removes this account.')}</p>
            )}
            {error && (
              <p role="alert" className="st-note red">
                {error}
              </p>
            )}
            <div className="st-line">
              <button
                type="submit"
                disabled={busy}
                className={'st-btn ' + (mode === 'delete' ? 'danger' : 'primary')}
              >
                {mode === 'delete' ? titles.delete : l('सहेजें', 'Save changes')}
              </button>
              <button type="button" disabled={busy} className="st-btn" onClick={close}>
                {l('रद्द करें', 'Cancel')}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Panel>
  )
}
