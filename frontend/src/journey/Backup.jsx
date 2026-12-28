import { useState } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { useJournal } from './JournalProvider'
import { archive, unpack } from './journalArchive'
import { blank } from './journal'

export default function Backup() {
  const { l } = useLanguage()
  const { data, scope, member, save, protected: secured } = useJournal()
  const [busy, working] = useState(false)
  const [status, message] = useState('')
  const empty = JSON.stringify(data) === JSON.stringify(blank())
  async function submit(e) {
    e.preventDefault()
    const form = e.currentTarget
    const input = new FormData(form)
    const password = input.get('password')
    working(true)
    message('')
    try {
      if (input.has('archive')) {
        const copy = await unpack(input.get('archive'), scope, password)
        if (
          !empty ||
          !secured ||
          !confirm(member.name + ' · ' + l('इस जर्नल को वापस लाएँ?', 'Restore this journal?'))
        )
          return
        const ok = await save((previous) => {
          if (previous !== data) throw Error()
          return copy
        })
        if (!ok) throw Error()
        message(l('जर्नल वापस मिला।', 'Journal restored.'))
      } else {
        if (password !== input.get('confirm'))
          return message(l('पासफ़्रेज़ अलग हैं।', 'Passphrases do not match.'))
        const blob = await archive(data, scope, password)
        if (blob.size > 64 * 1024 ** 2) return message(l('फ़ाइल 64 MB से बड़ी है।', 'Backup exceeds 64 MB.'))
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'sanjeevani-' + new Date().toISOString().slice(0, 10) + '.sjournal'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 30000)
        message(l('डाउनलोड शुरू हुआ।', 'Backup download started.'))
      }
      form.reset()
    } catch {
      message(
        l(
          'फ़ाइल, खाता, सदस्य और पासफ़्रेज़ जाँचें।',
          'Check the file, account, member and backup passphrase.',
        ),
      )
    } finally {
      working(false)
    }
  }
  return (
    <details className="jr-card">
      <summary>
        {l('सुरक्षित बैकअप', 'Encrypted backup')} · {member.name}
      </summary>
      <p>
        {l(
          'इस सदस्य का पूरा स्थानीय जर्नल और फ़ाइलें। खाते के रिमाइंडर और चैट अलग हैं। पासफ़्रेज़ सुरक्षित रखें।',
          'Includes this member’s entire device journal and files. Account reminders and chats are separate. Keep the backup passphrase safe. It cannot be recovered.',
        )}
      </p>
      <form onSubmit={submit}>
        <label>
          {l('बैकअप पासफ़्रेज़', 'Backup passphrase')}
          <input required type="password" autoComplete="new-password" name="password" minLength={10} />
        </label>
        <label>
          {l('दोहराएँ', 'Repeat backup passphrase')}
          <input required type="password" autoComplete="new-password" name="confirm" />
        </label>
        <button disabled={busy}>{l('बैकअप डाउनलोड करें', 'Download backup')}</button>
      </form>
      <p>
        {l(
          'वापसी के लिए इसी खाते और सदस्य का खाली, सुरक्षित जर्नल खोलें।',
          'Restore into an empty, passphrase-protected journal for the same account and member.',
        )}
      </p>
      {secured && empty && (
        <form onSubmit={submit}>
          <input type="file" name="archive" aria-label="Journal backup" accept=".sjournal" required />
          <label>
            {l('पुराना बैकअप पासफ़्रेज़', 'Original backup passphrase')}
            <input type="password" name="password" required minLength={10} />
          </label>
          <button disabled={busy}>{l('वापस लाएँ', 'Restore backup')}</button>
        </form>
      )}
      <p role="status">{status}</p>
    </details>
  )
}
