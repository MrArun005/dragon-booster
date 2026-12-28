import {sources} from '../sources.js';
import { BIKES, PARTS, tuned } from '../sim/bikes.js';
import { CHAPTERS } from '../story/chapters.js';

const price = v => '₹'+v.toLocaleString('en-IN');
const paint = v => '#'+v.toString(16).padStart(6,'0');
const palette = [0xb62227,0xff9b19,0xf5e9cb,0x01ad9d,0x2462df,0x643bb8,0x212432];
const tabs = ['Bikes','Workshop','Campaign','Test rides'];
const books = ['The Night Mile','Dragon Cup','Open Road Relay'];
const ranges = [[0,8],[8,12],[12,24]];
const maps = [15,18,14,0,2,3,4,5,8,9,11,7];
const tips = {
  engine:'For timed races and long straights. Fit this first if you keep losing on speed.',
  tyres:'For sharper steering in bends. Useful in Cedar Hollow and on White Pass.',
  armour:'Adds maximum health. Choose this if the pack keeps knocking you off.'
};
export function workshop(pages,save,show,initial='Bikes',selected=save.data.bike,relay=false){
  const D=save.data;
  let tab=initial, book=relay?2:D.chapter<8?0:D.chapter<12?1:2, message='';
  const button=(action,value,label,active=false,disabled=false)=>
    `<button type="button" data-action="${action}" data-value="${value}" class="${active?'selected':''}" ${disabled?'disabled':''}>${label}</button>`;
  let resolve;
  const result=new Promise(ok=>resolve=ok);
  const panel=pages.e;
  panel.classList.remove('hide');
  panel.classList.add('workshop');
  function draw(){
    const bike=BIKES.find(b=>b.id===selected), own=D.owned[selected], stats=tuned(bike,own), wear=own?.wear||0;
    const color=own?.paint??bike.paint;
    const repair=wear?`<p class="damage">${wear}% paint damage · Free repair available</p>`:'';
    const details=`<header><div><small>BASH’S GARAGE &nbsp; / &nbsp; ${Object.keys(D.owned).length} OF ${BIKES.length} OWNED</small>
      <h2>${bike.name}</h2></div><b>${price(D.cash)}</b></header>
      <nav>${tabs.map(t=>button('tab',t,t,t===tab)).join('')}</nav>`;
    let body='';
    if(tab==='Bikes'){
      const locked=!own && D.cash<bike.price;
      body=`<p>${bike.about}</p><div class="measures">${[[Math.round(stats.top*3.6),'km/h'],[stats.pull.toFixed(1),'Pull'],[stats.grip.toFixed(2),'Grip'],[stats.tough,'Health']].map(([a,b])=>`<div><strong>${a}</strong><small>${b}</small></div>`).join('')}</div>
        <div class="fleet">${BIKES.map(b=>button('view',b.id,`<i style="background:${paint(D.owned[b.id]?.paint??b.paint)}"></i>${b.name}<small>${D.bike===b.id?'Equipped':D.owned[b.id]?'Owned':price(b.price)}</small>`,b.id===selected)).join('')}</div>
        ${repair}<div class="actions">${button('equip','',D.bike===selected?'Equipped':own?'Equip bike':locked?'Need '+price(bike.price-D.cash)+' more':'Buy · '+price(bike.price),true,locked||D.bike===selected)}
        ${button('rev','','Rev engine')}${button('tab','Test rides','Free test ride')}</div>
        <p class="note">Recorded engine · ${sources[selected]} · Free test rides</p>`;
    }else if(tab==='Workshop'){
      body=own?`<div class="service"><small>BODYWORK &nbsp; / &nbsp; ${100-wear}%</small>
        <progress value="${100-wear}" max="100"></progress>
        <p>${wear?'Scuffed paint from a fall. Use Free repair to restore this finish.':'No repairs needed. Your paintwork is clean.'}</p>
        ${button('repair','','Free repair',true,!wear)}
        <p class="note">Falls scratch paint only. Health resets before every race. Collect white boxes to recover up to 45 health while riding.</p></div>
        <h3>Paint shop · Free</h3><div class="swatches">${[bike.paint,...palette].map((c,i)=>button('paint',c,`<i style="background:${paint(c)}"></i><small>${['Stock','Red','Gold','Ivory','Jade','Blue','Violet','Black'][i]}</small>`,color===c)).join('')}</div>
        <h3>Performance parts</h3><p class="note">Each upgrade stays on this bike. Prices are for the next level.</p>
        ${Object.entries(PARTS).map(([key,p])=>{const n=own[key]??0,cost=p.price[n];return `<article><div><strong>${p.name} · ${n}/3</strong><p>${p.says} per level. ${tips[key]}</p></div>${button('part',key,cost===undefined?'Max level':price(cost),false,cost===undefined||cost>D.cash)}</article>`}).join('')}`:
        `<p>Buy this bike to customise it, or service your equipped bike.</p>${button('view',D.bike,'Service my bike',true)}`;
    }else if(tab==='Campaign'){
      const [lo,hi]=ranges[book];
      body=`<p>Campaign bike · ${BIKES.find(b=>b.id===D.bike).name} · ${Math.min(D.chapter,24)}/24 complete</p>
        <div class="books">${books.map((b,i)=>button('book',i,b,i===book)).join('')}</div>
        <p class="note">Play in order for rewards. Preview locked relay chapters free on the ${bike.name}. Previews leave your campaign progress unchanged.</p>
        ${CHAPTERS.slice(lo,hi).map((ch,j)=>{const i=lo+j;return button(i>D.chapter?'preview':'play',i,`<b>${i+1}. ${ch.title}</b><small>${ch.place} · ${i>D.chapter?(i>=12?'Preview':'Locked'):D.best[ch.id]?'Replay':price(ch.prize)}</small>`,i===Math.min(D.chapter,23),i>D.chapter&&i<12)}).join('')}`;
    }else{
      body=`<p>Choose a map for a free race on the ${bike.name}. Finish in the top three. No wear or payouts.</p>
        <p class="note">Pass a crowd gate at 150 km/h to earn 18 boost. Press Shift when the bar is full.</p>
        <div class="fleet">${maps.map(i=>{const c=CHAPTERS[i];return button('map',i,`${c.place}<small>${c.hour} · ${(c.length/1000).toFixed(1)} km</small>`)}).join('')}</div>`;
    }
    panel.innerHTML=`<section>${details}<div role="status">${message}</div>${body}<footer><button data-mixer>Sound mix</button>${button('exit','','Title screen')}${tab!=='Campaign'?button('tab','Campaign','Story · '+Math.min(D.chapter+1,24),true):''}</footer></section>`;
  }
  function click(e){
    const b=e.target.closest('[data-action]'); if(!b||b.disabled)return;
    const {action:a,value:v}=b.dataset; message='';
    const at=panel.scrollTop;
    if(['play','map','exit','preview'].includes(a)){
      panel.removeEventListener('click',click);
      panel.classList.add('hide');panel.classList.remove('workshop');
      resolve({action:a,index:Number(v),selected});return;
    }
    if(a==='rev'){
      if(!pages.audio.on){panel.querySelector('[role=status]').textContent='Sound is off. Enable it in Sound mix.';return;}
      pages.audio.rev();return;
    }
    if(a==='view') selected=v;
    if(a==='tab') tab=v;
    if(a==='book') book=+v;
    if(a==='equip'&&save.buyBike(selected)) message='Bike equipped for campaign and quick races.';
    if(a==='paint'&&save.paint(selected,+v)) message='New finish applied.';
    if(a==='repair'&&save.repair(selected)) message='Bodywork restored. No charge.';
    if(a==='part'&&save.buyPart(v,selected)) message=PARTS[v].name+' fitted.';
    if(['view','paint','repair','part','equip'].includes(a))show(selected);
    pages.audio.play(a==='part'?'cash':'ui'); draw();
    panel.scrollTop=['tab','book'].includes(a)?0:at;
  }
  draw();panel.scrollTop=0;panel.addEventListener('click',click);
  return result;
}
