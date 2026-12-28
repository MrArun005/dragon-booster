export function installMixer(audio,save){
  const dialog=document.createElement('dialog');
  dialog.id='mixer';
  dialog.innerHTML=`<form method="dialog"><header><strong>Sound mix</strong><button>Done</button></header>
    <label>Sound enabled<input type="checkbox"></label>
    ${Object.keys(audio.levels).map(k=>`<label>${k}<input type="range" min="0" max="100" data-bus="${k}"><output></output></label>`).join('')}
    <footer><button type="button">Reset levels</button></footer></form>`;
  document.body.append(dialog);
  const enabled=dialog.querySelector('input');
  const refresh=()=>{
    enabled.checked=audio.on;
    for(const slider of dialog.querySelectorAll('[data-bus]')){
      slider.value=audio.levels[slider.dataset.bus];
      slider.nextElementSibling.value=slider.value+'%';
    }
  };
  dialog.oninput=e=>{
    if(e.target===enabled){audio.set(enabled.checked);save.data.sound=audio.on;save.write();}
    else audio.mix(e.target.dataset.bus,Number(e.target.value));
    refresh();
  };
  dialog.querySelector('footer button').onclick=()=>{audio.mix();refresh();};
  dialog.onkeydown=e=>e.stopPropagation();
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-mixer]')){audio.wake();refresh();dialog.showModal();}
  });
}
