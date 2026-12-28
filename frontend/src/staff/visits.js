export const classifyEncounterTier = (symptomText = '', spo2 = '', temp = '', selectedTier = 'Green') => {
  if (selectedTier === 'Red') return 'Red'
  const text = (symptomText || '').toLowerCase()
  const spo2Num = parseFloat(spo2)
  const tempNum = parseFloat(temp)

  // Red urgency keywords or critical vitals
  const redKeywords = [
    'chest pain',
    'breathing distress',
    'saans',
    'unconscious',
    'behosh',
    'heavy bleeding',
    'khoon behna',
    'hypoxia',
    'seene me dard',
    'heart',
  ]
  if (redKeywords.some((k) => text.includes(k)) || (spo2Num && spo2Num < 90) || (tempNum && tempNum >= 103)) {
    return 'Red'
  }

  // Yellow urgency keywords or warning vitals
  const yellowKeywords = [
    '3+ din',
    '3 din',
    '4 din',
    'din se bukhar',
    'severe pain',
    'tez dard',
    'dehydration',
    'vomiting',
    'ulti',
    'chakkar',
  ]
  if (
    yellowKeywords.some((k) => text.includes(k)) ||
    (spo2Num && spo2Num < 95) ||
    (tempNum && tempNum >= 100)
  ) {
    return 'Yellow'
  }

  return selectedTier || 'Green'
}

export function mergeVisits(local, remote) {
  const byId = new Map(remote.map((r) => [r.id, r]))
  const result = local.map((row) => {
    const saved = byId.get(row.id)
    byId.delete(row.id)
    if (!saved || !row.synced) return row
    return {
      ...row,
      reviewOn: saved.reviewOn || row.reviewOn || '',
      followedUp: !!(saved.followedUp || row.followedUp),
    }
  })
  for (const row of byId.values()) {
    result.push({
      ...row,
      synced: true,
      createdAt: row.createdAt || null,
      reviewOn: row.reviewOn || '',
      followedUp: !!row.followedUp,
    })
  }
  return result
}

export function needsReview(row) {
  return !row.followedUp && (['Yellow', 'Red'].includes(row.tier) || !!row.reviewOn)
}

export function today() {
  const d = new Date()
  return new Date(d.getTime() - 60000 * d.getTimezoneOffset()).toISOString().slice(0, 10)
}
