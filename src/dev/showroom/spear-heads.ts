export type SpearHead = {
  tip: readonly [number, number, number];
  tailY: number;
  mesh: string;
  vertex: number;
  // Auxiliary forward-facing edge and tine vertices in the same primitive.
  // The socket, guard, tassel and back of the hook do not land a thrust.
  edgeVertices: readonly number[];
  label: string;
  detail: string;
  note: string;
  roll: number; // Palm rotation about the shaft, in degrees.
  seatMm: number; // Axial grip offset from the short spear at 26° palm tilt.
};

// Mounted bar space, +Y towards the point. Each submesh shares the
// vertex buffer, so record the primitive that actually indexes the tip.
export const spearHeads: Record<string, SpearHead> = {
  short_spear: {
    roll: 124, seatMm: 0,
    note: '平刺上胸，沉身追刺圆扣，再从肩侧向前下方猛刺。第三击触靶后，右拳继续往前下方压，假人随矛尖后仰。切到让位版可对照同一帧。',
    tip: [.000254433, 1.56799996, .000964336], tailY: -.4625, mesh: 'short_spear_4', vertex: 10110,
    edgeVertices: [9841, 9887, 8249, 9865, 9601, 9647, 8015, 9631, 9457, 9503],
    label: '矛尖', detail: '三击都跟踪短矛尖端最先触靶的同一处刃尖，模型顶点 10110。',
  },
  long_spear: {
    roll: 124, seatMm: 34,
    note: '右肩带动长杆，配重尾沿右侧收放。矛尖连刺上胸和圆扣，第三刺压向头靶。挥空时长杆继续前探，再由肩肘带回。',
    tip: [0, 2.246000051, .00174], tailY: -1.299, mesh: 'long_spear_3', vertex: 8289,
    edgeVertices: [8272, 8388, 8256, 8372, 8163, 8369, 8248, 8364],
    label: '矛尖', detail: '三击都跟踪长矛菱形矛头的尖端，模型顶点 8289。',
  },
  trident: {
    roll: 196, seatMm: 27.56,
    note: '三齿横排，中齿先到。前两刺由上胸追到圆扣，第三刺把整副叉头向前下方压。对照挥空，看两侧叉齿如何越过靶位。',
    tip: [.000232001, 1.753000021, .00001131], tailY: -.66, mesh: 'trident_3', vertex: 12395,
    edgeVertices: [16927, 24066, 10886, 11974, 19811, 26950, 16889, 24028, 16865, 24004],
    label: '中齿', detail: '中齿比左右两齿更长。三击都跟踪中齿尖端，模型顶点 12395。',
  },
  boar_spear: {
    roll: 196, seatMm: 34,
    note: '叶刃先到，两侧横挡随杆前送。平刺上胸后沉身追刺，提拳重刺时右肩继续前压，最后沿杆身方向抽回。',
    tip: [.001635286, 1.819000006, 0], tailY: -.618, mesh: 'boar_spear_5', vertex: 4160,
    edgeVertices: [5490, 5536, 3898, 5514, 5250, 5296, 3664, 5280, 5154, 5200],
    label: '刃尖', detail: '三击都跟踪横挡前方的叶形刃尖，模型顶点 4160。',
  },
  hook_spear: {
    roll: 112, seatMm: 34,
    note: '直尖在前，倒钩留在后方。平刺上胸，沉身追刺圆扣，第三刺从肩侧下压。先沿矛轴退出，转腕后再收回右侧。',
    tip: [.00957, 1.766000032, .00059914], tailY: -.5735, mesh: 'hook_spear_1', vertex: 11447,
    edgeVertices: [11248, 11748, 16532, 19935, 11220, 11720, 16504, 19907, 10064],
    label: '直尖', detail: '三击都跟踪钩矛前端的直尖，模型顶点 11447。倒钩在直尖后方。',
  },
};
