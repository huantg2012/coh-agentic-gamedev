import { editions } from '../archive.mjs';
import { bladeNotes } from './blade-finish.mjs';
import { poleNotes } from './pole-finish.mjs';
import { handleNotes } from './handle-finish.mjs';

// Written from the workshop drawings before sculpting. One brief per changed
// edition, never inferred from the sculpt, its hole coordinates or its renders.
export const briefs = {
  iron_hammer_d1: {
    finishFrom: '09',
    outline: '方锤的击面与锤腹连为一块锻铁，亮色只出现在磨损的棱线上。',
    structure: '铁箍包紧桦木颈，铜夹从两侧夹紧。转到下方也不能看到夹层、浮片或木料穿出。',
    transition: '沾染起于船锚左上方一根放射纹的末端，局部起珠，锤腹尚未裂开。',
    surface:
      '击面有锤击留下的麻坑，磨亮的棱角过渡到发黑的锤腹。青白珠斑有暗根，桦木有分层横纹，皮带边缘因握持磨亮。',
    preserve: '保留船锚徽、铜夹、红皮握把、腕绳、两端击面及握点。',
  },
  crowbar_d4: {
    finishFrom: '09',
    outline: '弯头内侧长出一枚朝外钩回的副钩。侧视能辨认独立的钩尖和主钩之间的空隙。',
    structure: '钩肩从铜套上缘分岔成错层铁肋，弯头回接，透空处能看到厚度和青黑内壁。',
    transition: '从弯头向下的扭转延续到铜套两侧，铜套以下仍有斜走的裂脉，止于皮柄上沿。',
    surface: '红漆在杆棱磨薄，漆面有细碎缺口。裂脉露出带暗边和磨亮刃缘的铁层，能与掉漆区分。铜套和钢钩的反光不同。',
    preserve: '保留扁口双趾、罗盘铜套、牙坠、皮握把、扁楔及实际击打面。',
  },
  cane_d4: {
    finishFrom: '09',
    outline: '两条宽窄不同的乌木肋从银套下分离，沿杖身盘转，到杖脚上方才合拢。',
    structure: '上下两处纺锤形透空在腰间前后穿行，腰部可见遮挡与纵深，不能缩回一段直杆。',
    transition: '前层的浅色翻边斜穿腰部，与后层错开，侧后方仍能追踪同一股木纤维。',
    surface: '乌木纤维沿脊线分流，露出浅色断面与青黑凹壁。木孔顺着杖腰穿行，银套和象牙的反光有别。',
    preserve: '保留象牙卷须、眼睛、银套和杖脚，留足弯柄与指腹净空。',
  },
  telescopic_baton_d4: {
    finishFrom: '09',
    outline: '银管从宽底到窄顶卷成偏心的螺壳，下部开口宽，上部逐渐收窄。',
    structure: '折层跨越套管接缝，正面与侧面能读到错位的孔腔。禁止四个独立单孔重复堆叠。',
    transition: '沿各节接缝能追踪连续斜向翻卷的凸脊。金色接头局部露出，不能截断整条脊线。',
    surface: '卷脊磨出冷银亮边，凹槽、内壁转入青黑色。金接头与钢管分色，蓝皮握柄保留压纹。',
    preserve: '保留各节连接位置、顶球、蓝皮握柄、星光蓝宝石和三击接触点。',
  },
};

// Preserve the released sculpt and the four original reference studies. These
// directions apply only to graded weapon patterns in the current catalogue.
const finishes = { ...bladeNotes, ...poleNotes, ...handleNotes };
const transitions = [
  '珠斑有暗根，保留周围未破损的底色和光泽。',
  '沿浅裂留出磨白的唇边，氧化色停在凹处。',
  '破口外缘磨亮，内壁转暗，正反面都要能追踪裂纹。',
  '翻卷的母材从外缘贯穿到孔壁，深处保留湿润的青黑色。',
];
for (const { kind, id, patternId, detail, grade, gradeName, grip } of editions) {
  if (kind !== 'weapon' || briefs[id] || !finishes[patternId]) continue;
  const { surface, preserve } = finishes[patternId];
  const recut = patternId === 'iron_hammer';
  briefs[id] = {
    series: true,
    materialOnly: !recut,
    finishFrom: patternId === 'cane' && grade > 1 ? '07' : '05',
    outline: detail,
    structure: recut
      ? '锻铁击面连入锤腹，' +
        (grade === 2 ? '侧翼隆起。' : '原有裂口穿过侧翼。') +
        '木颈止于套箍内，仰看无浮片和穿出。'
      : '保持本档三视轮廓和既有孔口、接缝，复查持握姿态。' + grip + '。',
    transition: gradeName + '。' + transitions[grade - 1],
    surface,
    preserve,
  };
}
