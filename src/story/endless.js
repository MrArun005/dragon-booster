import { CHAPTERS } from './chapters.js';
import { rng } from '../core/math.js';

const roads = [0, 8, 3, 4, 1, 9, 11, 2, 5, 15, 18, 14];
const episodes = [
  ['The dead frequency', 'I heard a kid on Dev’s old radio channel. She knew our call sign.', 'She said to find the bikes with blue tape on their mirrors.', 'I see them. Three riders by the bridge. They’re waiting for you.'],
  ['Blue tape', 'Those riders used to take medicine across town when the buses stopped.', 'I remember. Dev came home with a freezer box tied to his seat.', 'The kid’s name is Leela. Her dad rode with them. He left his radio on the last bus.'],
  ['Last bus home', 'The bus is in the depot. They found the radio under a seat.', 'Play the last message. I know that engine.', 'That’s a generator. The old clinic still has power.'],
  ['The long way round', 'Someone’s locked the gates by the clinic. Take the service road.', 'The one we learned to ride on? I still owe the fence an apology.', 'See the lights? The whole street came out to guide us in.'],
  ['A borrowed battery', 'Leela’s dad is fine. He’s been running the clinic on a bike battery.', 'Then we’ll bring him a spare. And a ride home.', 'Half the field just pulled over to offer batteries. We have enough for a year.'],
  ['Open channel', 'Leela wants to keep the channel open for anyone who needs a ride.', 'Tell her I’ll take the first shift.', 'You’re on air, Seven. The next call is yours.']
];
const shifts = [
  ['The night shift','A baker missed the last train. Her crew starts in an hour.','Tell her the sidecar is on its way.','She left us a bag of hot bread. Save me one.'],
  ['Relay runners','The school relay team left their medals in a taxi.','Get me the plate. I’ll find the cab.','Cab found. The driver’s cheering louder than the parents.'],
  ['One last reel','The cinema projector broke halfway through the last show.','Bash still has a spare belt in the garage.','They’re rolling again. Two seats in the back are ours.'],
  ['Rain on the roof','The animal shelter needs tarps before the next storm.','Ask Rosa to take the heavy ones. I’ll bring rope.','Every kennel’s dry. Rosa’s going home with a puppy.'],
  ['Home crowd','The junior riders are holding their first race. They need a lead bike.','Can I take the slow lap with them?','They want you back next week. Apparently you’re quite good at going slow.'],
  ['The good ear','A mechanic heard a loose chain on the radio. He thinks it’s yours.','Mine’s fine. Check the bike behind me.','Good catch. That rear sprocket was down to three teeth.']
];
export function route(leg, choice=0) {
  const r=rng(701 + leg*97 + choice*43);
  const base=CHAPTERS[roads[(leg*5 + choice*3 + Math.floor(leg/roads.length)) % roads.length]];
  const [title,call,reply,news]=leg<episodes.length ? episodes[leg] : shifts[(leg-episodes.length)%shifts.length];
  const tier=Math.min(5,Math.floor(leg/3));
  const goals=[
    [{place:Math.max(2,5-Math.floor(tier/2))},'Finish in the top '+Math.max(2,5-Math.floor(tier/2))],
    [{grab:3+tier},'Collect '+(3+tier)+' parcels'],
    [{downs:2+Math.floor(tier/2)},'Knock off '+(2+Math.floor(tier/2))+' riders'],
    [{style:250+100*tier},'Bank '+(250+100*tier)+' style points']
  ];
  const [goal,task]=goals[(leg+choice)%4];
  return { ...base, id:'endless', title, task, goal, seed:1+Math.floor(r()*1e8),
    length:2600+Math.floor(r()*700)+tier*220, pace:44+tier*1.3,
    traffic:9+tier, armed:1+Math.floor(tier/2), field:7, fight:.28+tier*.055,
    cops:leg>1 && r()<.46?[.45]:[], ramps:440, prize:3000+tier*400,
    rivals:[{who:'rosa',bike:'kestrel',hp:92,pace:45+tier,fight:.45}],
    before:[['mina',call],['ari',reply],['rosa',task+'. I’ll meet you past the line.']],
    talk:[[.08,'mina',task+'. Watch the traffic.'],[.41,'rosa','Look for the fans by the parked bikes. They know every bend.'],[.76,'ari','Almost there. Keep the channel open.']],
    report:news };
}
