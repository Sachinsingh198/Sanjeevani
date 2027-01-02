import test from 'node:test'
import assert from 'node:assert/strict'
import {calendarRows,measurementSeries,monthDays,reminderAt} from '../src/journey/careDates.js'

test('future reminder uses local time, crosses leap day and rejects past reminders',()=>{
  const at=reminderAt('2028-03-01','09:30',1,0)
  assert.equal(at,new Date(2028,1,29,9,30).toISOString())
  assert.equal(reminderAt('2028-03-01','09:30',7,Date.parse(at)),null)
  assert.equal(reminderAt('2027-02-29','09:30',0,0),null)
  assert.equal(monthDays('2028-02').length,29)
})

test('calendar combines unlocked plans, confirmed appointments and future daily reminders without doubles',()=>{
  const profiles=[{id:'self',events:[{id:'p1',due:'2027-02-05',kind:'plan'}]},
    {id:'child',events:[]},{id:'locked'}]
  const when=new Date(2027,1,5,12).toISOString()
  const appointment={mine:true,kind:'appointment',status:'accepted',id:'one',when}
  const daily={status:'active',schedule_kind:'daily',next_due_at:new Date(2027,1,27,8).toISOString(),meta:{memberId:'child'}}
  const items=calendarRows(profiles,[appointment,{...appointment,member:'locked'},{...appointment,status:'cancelled'}],[
    daily,{...daily,meta:{memberId:'locked'}},{...daily,status:'dismissed'},
    {status:'active',next_due_at:when,meta:{planId:'p1'}},
    {status:'active',next_due_at:when,client_uid:'visit-one'},
  ],'2027-02')
  assert.deepEqual(items.map(r=>[r.day,r.kind,r.member]),[
    ['2027-02-05','plan','self'],['2027-02-05','appointment','self'],
    ['2027-02-27','reminder','child'],['2027-02-28','reminder','child']])
})

test('measurement dates take precedence over entry order and units never mix',()=>{
  const sample=(date,value,unit='mg/dL')=>({reading:{date,value,label:'Blood glucose',unit}})
  const series=measurementSeries([sample('2027-01-04','100'),sample('2027-01-03','6','mmol/L'),
    sample('2027-01-03','99'),sample('2027-01-01','98'),sample('2027-01-05','105'),sample('2027-01-04','')],
    '2027-01-02','2027-01-04')
  assert.deepEqual(series.map(s=>s.points.map(p=>p.value)),[[99,100],[6]])
})
