import { damp, smooth } from '../core/math.js';

// First three channels shape the expression. Last channel controls lip rounding.
export function direction(text){
  if(/never came home|gone|sorry|lost|miss|afraid|hurt|quiet|wrong|dead|alone|hospital/i.test(text)) return [-.74,.48,.18];
  if(/watch|careful|hurry|now!|stop|danger|angry|fight|knock|stay away|busted/i.test(text))return [-.37,-.88,.56];
  if(/smil|thank|grin|ha!|good|won|win|beautiful|well done|proud|love|cheer|accordion|lunchbox/i.test(text))return [.95,.36,.34];
  if(text.includes('?'))return [.08,.94,-.16];
  return text.includes('!')?[.56,.68,.16]:[.08,-.09,.05];
}
export class Performance {
  constructor(who,text){
    this.text=text;this.emotion=direction(text);
    this.seed=[...who].reduce((n,c)=>n+c.charCodeAt(0),0);
    this.age=this.mouth=this.round=this.emphasis=0;
  }
  step(dt,index,speaking){
    const t=this.age+=dt, start=this.seed*.41;
    const [smile,brow,squint]=this.emotion;
    const phrase=this.text.slice(Math.max(0,index-3),index).toLowerCase();
    const vowel=/[aeiouy]/.test(phrase);
    const shut=/[mbp\s.,!?]$/.test(phrase);
    const pulse=.68+.32*Math.sin(t*27+start);
    this.mouth=damp(this.mouth,!speaking||shut?0:vowel?pulse:.24,29,dt);
    this.round=damp(this.round,speaking&&/[ouw]/.test(phrase)?1:0,24,dt);
    const accent=speaking && (/[!?.,]/.test(phrase)||t<.32||Math.sin(t*4.1+start)>.7);
    this.emphasis=damp(this.emphasis,accent?1:0,accent?12:4,dt);
    const weight=(.54+.46*smooth(0,.42,t))*(speaking?1:.79);
    const blinkTime=1.16+this.seed%13*.085;
    const blink=1-smooth(.014,.102,Math.abs(t%(blinkTime+2.09)-blinkTime));
    const glance=Math.tanh(Math.sin(t*2.21+start)*6);
    return {smile:smile*weight,brow:brow*weight+.17*this.emphasis,squint:squint*weight,
      rounded:this.round,jaw:this.mouth,blink,gaze:.57*glance+.18*Math.sin(4*t),
      turn:.24+.08*Math.sin(t*1.52+start)+.042*glance,
      lift:.947-.24*this.emphasis+.044*Math.sin(t*2.5),
      gesture:this.emphasis,hand:this.seed%2?1:-1};
  }
}
