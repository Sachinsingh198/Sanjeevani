import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { getActiveFamilyMember, getFamilyMembers, setActiveFamilyMember } from '../lib/familyStore'
import { blank, credentials, readJournal, writeJournal } from './journal'
import './journey.css'

const Journal = createContext(null)
// eslint-disable-next-line react-refresh/only-export-components
export const useJournal = () => useContext(Journal)

export default function JournalProvider({ children }) {
  const { user } = useAuth()
  const [, refresh] = useState(0)
  useEffect(() => {
    const sync = () => refresh(i => i+1)
    window.addEventListener('sj-member', sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('sj-member', sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const member = user?.id ? getActiveFamilyMember(user) : null
  const scope = member ? user.id + '/' + member.id : null
  return <Scoped key={scope} scope={scope} member={member}>{children}</Scoped>
}

function Scoped({ scope, member, children }) {
  const { user, logout } = useAuth()
  const { l } = useLanguage()
  const { pathname, state } = useLocation()
  const [record, setRecord] = useState(null)
  const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState('')
  const [handoff, setHandoff] = useState(null)
  const carry = content => {
    const token = crypto.randomUUID()
    setHandoff({token,content})
    return {state:{token}}
  }
  const current = useRef(null)
  const queue = useRef(Promise.resolve())
  const publicPage = ['/', '/try', '/verify-note', '/about','/login','/register','/care/guest','/care/voice','/care/schemes','/care/nearby','/care/offline','/care/search'].includes(pathname)
  const replace = value => {
    if (value.locked) setHandoff(null)
    current.current = value
    setRecord(value)
  }
  useEffect(() => {
    let active = true
    if (scope) readJournal(scope).then(r => { if (active) replace(r) })
      .catch(() => { if (active) replace({ unavailable:true, data:blank() }) })
    const lock = () => {
      if (current.current?.auth && document.hidden) replace({ locked:true })
    }
    document.addEventListener('visibilitychange', lock)
    return () => { active = false; document.removeEventListener('visibilitychange', lock) }
  }, [scope])

  const save = (change, auth) => {
    if (!scope || !current.current?.data || current.current.unavailable) {
      toast.error(l('डिवाइस स्टोरेज उपलब्ध नहीं है','Device storage unavailable'))
      return Promise.resolve(false)
    }
    const run = async () => {
      const previous = current.current
      if (!previous?.data) return false
      const data = change(previous.data)
      const nextAuth = auth === undefined ? previous.auth : auth
      try {
        await writeJournal(scope, data, nextAuth, previous.version)
        if (current.current === previous) replace({ data, auth:nextAuth, version:previous.version+1 })
        return true
      } catch {
        toast.error(l('सहेज नहीं पाए। पेज फिर खोलें।','Could not save. Reload to check for changes in another tab.'))
        return false
      }
    }
    queue.current = queue.current.then(run, run)
    return queue.current
  }
  const add = event => save(data => ({ ...data, events:[{ id:crypto.randomUUID(), at:new Date().toISOString(), ...event }, ...data.events] }))
  const protect = async password => save(data => data, password ? await credentials(password) : null)

  if (scope && !publicPage && !record) return <p role="status" className="p-6">{l('खुल रहा है…','Opening…')}</p>
  if (scope && !publicPage && record?.locked) return <main className="journey jr-narrow">
    <form className="jr-card" onSubmit={async e => {
      e.preventDefault()
      setBusy(true)
      try { replace(await readJournal(scope,password)) }
      catch { toast.error(l('खोल नहीं पाए','Could not unlock this journal')) }
      finally { setPassword(''); setBusy(false) }
    }}>
      <h1>{member.name} · {l('लॉक है','Locked')}</h1>
      <label>{l('पासफ़्रेज़','Journal passphrase')}<input type="password" required value={password} onChange={e => setPassword(e.target.value)}/></label>
      <button disabled={busy} className="jr-primary">{l('खोलें','Unlock')}</button>
      {getFamilyMembers(user).filter(m => m.id !== member.id).map(m => <button key={m.id} type="button" onClick={() => setActiveFamilyMember(m.id,user)}>{m.name}</button>)}
      <Link to="/care/guest">{l('अतिथि मोड','Guest mode')}</Link>
      <button type="button" onClick={logout}>{l('लॉग आउट','Sign out')}</button>
    </form>
  </main>
  return <Journal.Provider value={{ data:record?.data || blank(), member, scope, save, add, protect, carry,
    draft:handoff && state?.token === handoff.token ? handoff.content : null,
    protected:!!record?.auth, lock:() => replace({ locked:true }) }}>{children}</Journal.Provider>
}
