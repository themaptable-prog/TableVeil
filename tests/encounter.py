"""Encounter visibility, launch, discovery, height, turn, undo and save integration."""
from testbase import *
import sys

def seam(r):
    if r.request.url!=base+'app.js':
        return route(r)
    r.fulfill(content_type='text/javascript',body=(root/'app.js').read_text()+"""
window.trial={
  get s(){return local.encounter}, get ui(){return organiser}, get local(){return local},
  get state(){return session}, act,
  start(){
   const w=createWorld(1,13)
   const add=(id,role,asset,x,v={})=>w.items.push({id,role,asset,x,z:0,y:0,scale:1,name:id,rot:0,...v})
   add('Hero','pc','knight',0,{sightRange:3})
   add('Cleric','pc','ranger',2,{sightRange:2})
   add('Wolf','monster','wolf',-2,{y:1})
   add('FarAway','monster','guardian',5)
   add('Secret','monster','guardian',4,{private:true})
   setWorld(w)
   switchMode('Move')
  },
  async tests(){
   const {encounterProjection,changeEncounter}=await import('./encounter.js')
   const a=(ok,msg)=>{if(!ok)throw Error(msg)}
   const w=copy(local)
   const projection=(pc='Hero')=>encounterProjection(w,sightWorld(w,get,pc),get,{role:'player',pc})
   const send=(op,details={},m)=>changeEncounter(w,get,{wid:w.id,op,v:w.encounter.v,...details},m)
   a(send('add',{ids:['Hero','FarAway','Wolf','Secret']}),'add')
   a(send('start'),'start')
   const p=projection()
   a(!JSON.stringify(p).includes('Secret')&&!JSON.stringify(p).includes('FarAway'),'unseen slot')
   a(!JSON.stringify(projection('Cleric')).includes('Wolf'),'other player')
   a(send('ready',{ticket:p.ticket},{pc:'Hero',role:'player'}),'player ready')
   a(!send('ready',{ticket:p.ticket},{pc:'Hero',role:'player'}),'duplicate ready')
   const v=w.encounter.v
   a(send('advance'),'next')
   a(!send('advance',{v}),'duplicate advance')
   a(projection().current===null,'secret turn')
   a(send('rule',{ids:['FarAway'],pc:'Hero',value:'reveal'}),'reveal')
   a(projection().known.some(i=>i.id==='FarAway'&&!i.x&&!i.asset),'no location')
   a(!JSON.stringify(projection('Cleric')).includes('FarAway'),'targeted reveal')
   a(send('rule',{ids:['FarAway'],value:'conceal'}),'conceal')
   a(!projection().known.some(i=>i.id==='FarAway'),'conceal applies')
   a(send('hold'),'hold')
   a(w.encounter.current==='Wolf','held turn')
   a(send('undo')&&w.encounter.current==='FarAway','undo')
   a(send('redo')&&w.encounter.current==='Wolf','redo')
   a(!send('advance',{}, {role:'player',pc:'Hero'}),'player cannot advance')
   a(send('tag',{id:'Wolf',value:'Flying',public:true,rounds:2}),'tag')
   a(projection().status[0].value==='Flying','tag projection')
   a(send('round')&&w.encounter.status[0].rounds===1,'timed tag')
  }
}
""")
with sync_playwright() as pw:
 b=launch(pw)
 c=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
 c.route('**/*',seam)
 c.add_init_script("localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))")
 p=load(c)
 errors=[]
 p.on("pageerror",lambda e:errors.append(e.stack))
 p.set_default_timeout(60000)
 p.wait_for_function("window.trial")
 js=p.evaluate
 js("trial.start()")
 js("trial.tests()")
 def shot(k):
  if '--snap' in sys.argv:p.screenshot(path='/tmp/enc-'+k+'.png')
 def click(key,scope=''):
  p.locator('#encounter [data-enc="'+key+'"]'+scope).first.tap()
 shot('init')
 click('open')
 shot('mini')
 click('expand')
 shot('list')
 click('add')
 click('start')
 assert js('trial.s.current')=='Hero'
 shot('turn')
 click('advance')
 assert js("trial.s.current")=='Cleric'
 click('undo')
 assert js("trial.s.current")=='Hero'
 click('tab','[data-id=list]')
 click('detail','[data-id=Wolf]')
 shot('detail')
 p.locator('#encounter [data-control=snap]').tap()
 p.locator('#encounter [data-control=apply]').tap()
 assert js("trial.local.items.find(i=>i.id==='Wolf').y")==0
 click('fold')
 shot('compact')
 click('open')
 click('tile','[data-id=Cleric]')
 assert js('trial.ui.chosen')=='Cleric'
 assert js('trial.s.current')=='Hero'
 p.set_viewport_size({'width':675,'height':365})
 p.wait_for_timeout(400)
 shot('landscape')
 click('expand')
 shot('expanded')
 assert not errors,errors
 print('PASS · organiser, discovery, player ready, stale command rejection, holds, turn order, undo, height controls.')
 b.close()
