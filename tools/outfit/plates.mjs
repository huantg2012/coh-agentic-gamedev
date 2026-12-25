// Cut each artist's four-view plate into the first two workshop stages.
// Manual gutters follow the original drawings. Never regenerate concept art from a mesh.
import sharp from 'sharp';
import { plates } from './arsenal/plates.mjs';
import { save, subjects } from './archive.mjs';
const [key,source,revision='01'] = process.argv.slice(2);
const cuts = {
  ...plates,
  old0: ['solidify scatter retrograde delay siphon expand',286,[0,262,511,766,1008,1269,1536]],
  old1: ['muffle kindle stitch compress',290,[0,389,753,1120,1536]],
  old2: ['mirror abyss combust',346,[0,402,806,1254]],
  relics6: ['wax_sealed_button clouded_lens ceramic_capsule hollow_reed_joint sunken_inkstone hollow_eyelet',290,[0,282,543,737,1014,1243,1536]],
  relics7: ['ash_tooth creased_ticket_wallet double_hole_token sealed_flower_calyx split_porcelain_spoon paper_spiral',262,[0,269,523,758,1010,1280,1536]],
  relics8: ['wax_parcel resin_nodule ash_cocoon layered_hide',277,[0,394,752,1139,1536]],
  relics9: ['ceramic_seal salt_case stitched_pouch thin_shell_ovoid',289,[0,397,733,1119,1536]],
  relics1: ['salted_vial bone_clasp_mask lead_fastened_breastplate split_heel_boot coiled_tape_measure hollow_loom_shuttle',264,[0,276,494,754,1004,1248,1536]],
  relics2: ['gray_felt_glove scorched_scarf unlined_coat split_tongue_bell crooked_clay_whistle missing_tooth_music_box',288,[0,254,526,786,1022,1265,1536]],
  relics3: ['crooked_hook_needle wooden_thread_spool double_clasp_strap lead_type_stamp broken_eye_scale_weight waterlogged_spine',291,[0,307,544,770,1008,1288,1536]],
  relics4: ['silver_back_hand_mirror empty_photo_frame inverted_face_mask blind_needle_compass creased_negative one_eyed_puppet_head',266,[0,266,513,762,1037,1254,1536]],
  relics5: ['cold_ash_pipe ceramic_charcoal_box frosted_furnace_core brass_back_buckle wrinkled_bottom_satchel reverse_woven_basket',[293,269,271,271,264,271],[0,255,505,752,1006,1236,1536]],
  masks: ['mask_bilge mask_watch mask_quay mask_tide',315,[0,295,600,907,1246]],
  coats: ['coat_sail coat_pilot coat_diver coat_pearl',313,[0,330,663,991,1330]],
  bars1: ['crowbar_plain crowbar_good_standard crowbar_good_light crowbar_good_resistant crowbar_fine_standard',393,[33,224,406,578,768,957]],
  bars2: ['crowbar_fine_light crowbar_fine_resistant crowbar_excellent_standard crowbar_excellent_light crowbar_excellent_resistant',393,[33,224,406,578,768,957]],
  relics0: ['amber_beetle stopped_pocket_watch sealed_hourglass brass_monocle milky_fish_eye doorless_lantern',278,[0,229,505,755,1026,1210,1536]],
};
const [names,gutters,lines] = cuts[key];
const group = names.split(' ').map(id=>subjects.find(s=>s.id===id));
if (group.length!==lines.length-1 || group.includes(undefined)) throw Error('图板物件与目录不符 '+key);
const {width,height}=await sharp(source).metadata();
if (height<lines.at(-1) || width < 2*Math.max(...[gutters].flat())) throw Error('画板尺寸变化');
for (let i=0;i<lines.length-1;i++) {
  const item=group[i];
  const gutter = Array.isArray(gutters) ? gutters[i] : gutters;
  for(const [stage,left,right,caption] of [['concept',0,gutter,'造型原画'],['views',gutter,width,'正侧背结构']]) {
    const box={left, width:right-left, top:lines[i]+1, height:lines[i+1]-lines[i]-2};
    const image=await sharp(source).extract(box).webp({quality:96,effort:5}).toBuffer();
    const note=item.detail+' · '+(stage==='concept'?'看材质、重心与局部识别点。':'从左至右为正面、侧面和背面，依此确定厚度及背部结构。');
    save(item,stage,caption,note,[[stage+'.webp',item.name+' · '+caption,image]],revision);
  }
}
console.log(key,lines.length-1);
