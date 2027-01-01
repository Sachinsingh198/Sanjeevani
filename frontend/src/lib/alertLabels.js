export function alertLabels(l) {
  return {
    loading:l('जाँच रहे हैं…','Checking…'),
    pending:l('अभी देखा नहीं गया','Awaiting staff acknowledgement'),
    acknowledged:l('कर्मचारी ने देखा','Seen by staff'),
    unreachable:l('संपर्क नहीं हुआ','Staff could not reach you'),
    contacted:l('संपर्क दर्ज','Staff recorded contact'),
    referred:l('रेफ़रल दर्ज','Staff recorded a referral'),
    closed:l('फ़ॉलोअप पूरा','Staff closed follow-up'),
    unknown:l('स्थिति नहीं मिली','Status unavailable'),
  }
}
