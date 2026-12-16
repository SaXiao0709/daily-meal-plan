import { phases } from './cycle.mjs';

export const guides = {
  menstrual:['🩸','经期','#fce0da','低谷休养期','前列腺素参与子宫收缩，可能下腹坠、微胀气，早上也容易有点低落。','先问想不想抱抱，洗碗交给老公。','用纯生姜片加少许纯红糖冲温水，或泡杯纯路易博斯茶。想补铁，可以用纯瘦牛肉配温热软白米饭。'],
  follicular:['🌱','卵泡期','#e2eedb','慢慢找回元气','精力和心情可能慢慢回升，肚子也可能更舒服，按自己的节奏来。','一起轻松散步，累了就回家。','白煮蛋配软白米饭，慢慢吃，留意肚子的感受。'],
  ovulation:['✨','排卵期','#ffedbe','排卵窗口','食欲可能有点变化，也可能轻微腹胀。小口补水，吃得舒服最重要。','备好水和清淡的一餐。','用开水烫熟大虾仁或黑鱼片，搭配温热软白米饭。'],
  luteal:['🌿','黄体期','#dbede9','温柔放慢脚步','有些人肠胃蠕动变慢，容易胀气。吃慢一点，看看哪一餐更舒服。','少排些行程，主动接手家务。','清蒸鸡蛋配软白米饭，可以分小份吃。'],
  pms:['⚡','PMS','#f6dbe4','老公请温柔护驾','激素和五羟色胺的变化可能与烦躁、委屈和敏感有关，肚子也可能胀。你没有做错什么。','先听、别顶嘴，问问要抱抱还是安静陪着。','想吃热乎的，可以选纯瘦牛肉软白米饭，配一杯纯路易博斯茶。']
};

export function drawChart(model,marker,selected) {
  const {length,ovulation,keys} = model;
  const width = 310/length, x = d => 10+(d-.5)*width;
  const peak = (d,center,sigma) => Math.exp(-.5*((d-center)/sigma)**2);
  // Illustrative relative levels, not measurements. Use the same functions for
  // paths and markers and sample the pre-ovulatory high point at sub-day steps.
  const estrogen = d => 109 - 75*peak(d,ovulation-1,Math.min(2.45,(ovulation-1)/3.4)) -
    43*peak(d,ovulation+7,2.65);
  const progesterone = d => 117 - 73*peak(d,ovulation+7,3.1);
  function line(y,color) {
    const path = Array.from({length:(length-1)*4+1},(_,i) => {
      const d = 1+i/4;
      return (i ? 'L':'M') + x(d).toFixed(2)+' '+y(d).toFixed(2);
    }).join('');
    return `<path d="${path}" stroke="${color}" stroke-width="2.8" stroke-linecap="round" fill="none"/>
      ${marker ? `<circle cx="${x(marker)}" cy="${y(marker)}" r="4.8" fill="${color}" stroke="white" stroke-width="1.8"/>` : ''}`;
  }
  const band = keys.map((key,i) => `<rect data-phase="${key}" x="${10+i*width}" y="25" width="${width+.2}" height="106" fill="${guides[key][2]}" opacity="${key===selected ? .9 : .32}"/>
    <rect x="${10+i*width}" y="130" width="${width+.2}" height="6" fill="${guides[key][2]}"/>`).join('');
  const tick = marker ? Math.min(285,Math.max(45,x(marker))) : 165;
  return `<svg viewBox="0 0 330 159" role="img" aria-label="雌激素与孕激素趋势示意，${marker ? '今天是第'+marker+'天' : '无今日定位'}">
    ${band}
    <path d="M10 60H320M10 92H320" stroke="#dacbbe" stroke-dasharray="2 4"/>
    ${marker ? `<path d="M${x(marker)} 22V137" stroke="#764236" stroke-width="1.4" stroke-dasharray="4 3"/>` : ''}
    <text x="${tick}" y="16" text-anchor="middle" font-weight="700">${marker ? '📍今天 Day '+marker : length+' 天周期示意'}</text>
    ${line(estrogen,'#cf5269')}${line(progesterone,'#368578')}
    ${[1,ovulation,length].map(d=>`<text x="${x(d)}" text-anchor="middle" y="151">D${d}</text>`).join('')}
  </svg>`;
}

export function guideText(key,window) {
  const [icon,,,,body,action,food] = guides[key];
  return {
    guide:`<strong>${icon} ${phases[key][0]} · ${phases[key][1]}</strong>
      ${window ? '<p>'+window+'</p>':''}<p>${body}</p><p>给老公的话　${action}</p>`,
    food:`<h2>🍚 ${phases[key][0]} · 暖胃小贴士</h2><p>${food}</p>
      <p class="cy-fine">无麸质 × 低 FODMAP · 不加奶，不用预腌料、葱蒜或复合酱汁。核对配料和交叉接触，按个人耐受选份量。</p>`
  };
}
