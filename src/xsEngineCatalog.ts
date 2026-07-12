export type XsEngineEffect = {
  id: string;
  image: string;
  name: string;
  description: string;
  labels: string[];
};

export const XS_MUSIC_SCENES: XsEngineEffect[] = [
  {
    id: 'ase-1',
    image: '/www/png/ase-1-DzwMu8Lx.png',
    name: '五彩流光',
    description: '鼓点响起，五色光随节奏跳动，重鼓时同步骤亮如烟花，轻拍时渐暗似星火，每一次跃动都紧扣节拍，让音乐节奏可视化。',
    labels: ['五色渐变', '节拍闪烁', '流光晕染'],
  },
  {
    id: 'ase-2',
    image: '/www/png/ase-2-D8rUqBVk.png',
    name: '月影波澜',
    description: '键盘泛起清冷银辉，如月光洒在水面。随节奏起伏，银白光效像涟漪般层层扩散，重鼓处波澜骤起。',
    labels: ['月光银辉', '水波涟漪', '清冷律动'],
  },
  {
    id: 'ase-3',
    image: '/www/png/ase-3-DgYrO0QM.png',
    name: '五音跳动',
    description: '五音韵律聚焦键盘中央，宫音亮暖黄、徵音燃热烈红光，随旋律交替闪烁，收尾格外震撼。',
    labels: ['五音分区', '中央聚焦', '红光收尾'],
  },
  {
    id: 'ase-4',
    image: '/www/png/ase-4-Cg1pRAjG.png',
    name: '动感流光',
    description: '鼓点奏响，彩色光流便在键盘上掀起奔涌浪潮。快节奏时极速穿梭，慢节拍时似绸带轻摆。',
    labels: ['高速穿梭', '彩色光带', '动感浪潮'],
  },
];

export const XS_BUILTIN_EFFECTS: XsEngineEffect[] = [
  { id: 'ani-1', image: '/www/png/ani-1-xsxF-7Sl.png', name: '特斯拉电圈', description: '光流在虚拟电路中完成瞬时能量爆破，灯带随轨迹划出流畅亮线，闪烁频率同步运算节奏。', labels: ['动画', '三千雷动'] },
  { id: 'ani-2', image: '/www/png/ani-2-m0S6yFWE.png', name: '爱意绽放', description: '爱心形态的光效在虚拟空间中规律收缩，色阶随收缩节奏精准切换，像把彩虹揉进心跳。', labels: ['动画', '燕子！燕子！'] },
  { id: 'ani-3', image: '/www/png/ani-3-B2y760HA.png', name: '盗梦空间', description: '紫与深绿在层叠几何轮廓间交织，稳定运行时渐变渗透，模糊现实与幻境。', labels: ['动画', '盗梦空间'] },
  { id: 'ani-4', image: '/www/png/ani-4-Be-SSYf6.png', name: '超新星', description: '光效以核心为原点骤然炸开，炽金若飞溅的星屑，在扩散中渐次晕染。', labels: ['动画', '超新星'] },
  { id: 'ani-5', image: '/www/png/ani-5-Cq59v5QM.png', name: '风之印记', description: '湛蓝与翠绿似气流交织穿梭，沿轨迹轻盈掠过，在流动中层层叠染。', labels: ['动画', '风之印记'] },
  { id: 'ani-6', image: '/www/png/ani-6-CLT-1mun.png', name: '吃豆人', description: '纯黄色光效勾勒出经典轮廓，圆滚滚的光团沿预设轨迹移动，轻快而复古。', labels: ['动画', '吃豆人'] },
  { id: 'ani-7', image: '/www/png/ani-7-BDMPKwth.png', name: '心花怒放', description: '光效以心形为起点向外舒展，像花朵层层绽放般晕染开明媚色泽。', labels: ['动画', '心花怒放'] },
  { id: 'ani-love', image: '/www/jpg/ani-love-R4_afUC_.jpg', name: '心动', description: '由内而外的递进式绽放，每一层光瓣展开都带着轻盈韵律，鲜活灵动。', labels: ['动画', '心花怒放'] },
  { id: 'ani-8', image: '/www/jpg/ani-8-DfZ18OyM.jpg', name: '冷蓝电弧', description: '冷蓝色电弧从键盘中心迸发，沿键面迅速蔓延，犹如闪电般流转。', labels: ['动画', '电弧', '科技感', '冷色调'] },
  { id: 'ani-9', image: '/www/jpg/ani-9-oJiTLv1V.jpg', name: '春暖花开', description: '柔和的光从中心缓缓散开，粉白交织的色彩如花瓣舒展。', labels: ['动画', '花朵', '暖色调', '自然'] },
  { id: 'ani-10', image: '/www/jpg/ani-10-DWUIeTJE.jpg', name: '彩虹波浪', description: '七彩光影宛如海浪层层推进，从键盘一端涌向另一端，梦幻而鲜活。', labels: ['动画', '流动', '多彩'] },
  { id: 'ani-11', image: '/www/jpg/ani-11-Dq2lWj0y.jpg', name: '虚空电曈', description: '深邃蓝紫电弧在黑暗中闪耀，如虚空中睁开的光之瞳，冷冽而神秘。', labels: ['科幻', '闪电', '深邃'] },
  { id: 'ani-12', image: '/www/jpg/ani-12-DhiilsAa.jpg', name: '恶魔之花', description: '暗红与黑紫光线交织，如禁忌花朵在光影间散发炙热气息。', labels: ['暗影', '炽热', '力量'] },
  { id: 'ani-13', image: '/www/jpg/ani-13-BM0wtwDu.jpg', name: '地狱熔岩', description: '炽热红橙光带自核心喷涌，像熔岩般向外流淌并不规则闪烁。', labels: ['动画', '熔岩', '烈焰', '高对比'] },
  { id: 'ani-14', image: '/www/jpg/ani-14-Bdn3IwZb.jpg', name: '极光星云', description: '流动光线如极地星空中舞动的极光，冷暖色交织变幻，层次分明。', labels: ['梦幻', '星空', '宇宙'] },
  { id: 'ani-15', image: '/www/jpg/ani-15-IksLIC03.jpg', name: '万钧雷电', description: '光效如雷霆轰鸣般爆发，从中心向外急速扩散，伴随电光闪烁。', labels: ['雷霆', '震撼', '速度'] },
  { id: 'ani-16', image: '/www/jpg/ani-16-CgugpgX3.jpg', name: '量子共振', description: '律动光圈在键盘表面脉动扩散，如量子波动的能量共鸣。', labels: ['科技', '节奏', '未来'] },
  { id: 'ani-17', image: '/www/jpg/ani-17-BqGZEdKg.jpg', name: '流光溢彩', description: '多层次光带交错滑动，明暗变化如流水般自然，呈现绚丽渐变。', labels: ['流动', '多彩', '炫丽'] },
  { id: 'ani-18', image: '/www/jpg/ani-18-M8H8qDxV.jpg', name: '龙之秘宝', description: '金红色光芒从键盘深处浮现，如龙息灼燃的宝藏之光。', labels: ['神话', '尊贵', '炽热'] },
  { id: 'ani-19', image: '/www/jpg/ani-19-D0KdC3fS.jpg', name: '能量失控', description: '高能光脉极速跳动，色彩在瞬间爆发与收束之间切换。', labels: ['能量', '爆发', '科幻'] },
  { id: 'ani-20', image: '/www/jpg/ani-20-BgokucB5.jpg', name: '贪吃蛇', description: '单条流动光线沿键盘轨迹灵活穿梭，路径逐渐延展，尾迹依次淡出。', labels: ['动画', '流动', '趣味', '轨迹'] },
  { id: 'ani-21', image: '/www/jpg/ani-21-CuJ1nyJN.jpg', name: '小蝌蚪', description: '细小光点成群游动，轨迹灵动且随机分散，带来活泼的生命律动感。', labels: ['动画', '流动', '自然', '灵动'] },
  { id: 'ani-22', image: '/www/jpg/ani-22-DI8TSCMX.jpg', name: '绿脉生长', description: '青绿色光脉沿键位缓缓延展，如枝芽在暗处舒展生长。', labels: ['自然', '生长', '绿光', '治愈'] },
  { id: 'ani-23', image: '/www/jpg/ani-23-DidCk92W.jpg', name: '深海漩涡', description: '深蓝光影在键盘表面旋转汇聚，仿佛海底暗流卷起漩涡。', labels: ['深海', '漩涡', '沉浸', '冷色调'] },
  { id: 'ani-24', image: '/www/jpg/ani-24-zzBvD7eP.jpg', name: '生命年轮', description: '光圈如年轮般层层扩散，暖绿与柔光交替铺开，温润而安定。', labels: ['生命', '年轮', '扩散', '温润'] },
  { id: 'ani-25', image: '/www/jpg/ani-25-BV5JQMa3.jpg', name: '霜境寒潮', description: '冰蓝与霜白光效在键面上铺展，如寒潮掠过雪原，清透而锋利。', labels: ['冰霜', '寒潮', '冷色调', '清透'] },
  { id: 'ani-26', image: '/www/jpg/ani-26-DcfKsqip.jpg', name: '心动序曲', description: '柔粉光芒随节奏轻轻起伏，如心跳前奏在键盘间蔓延。', labels: ['心动', '浪漫', '律动', '柔光'] },
  { id: 'ani-27', image: '/www/jpg/ani-27-DNRH3I0h.jpg', name: '绚烂落日', description: '橙红与金黄光带缓缓流转，如落日余晖洒满天际，温暖开阔。', labels: ['落日', '暖色调', '渐变', '绚烂'] },
  { id: 'ani-28', image: '/www/jpg/ani-28-BltZP911.jpg', name: '随樱花起舞', description: '樱花粉与月光白缓缓交融，沿优雅弧形轨迹持续旋转流转。', labels: ['樱花粉', '月光白', '旋转流动', '柔美'] },
  { id: 'ani-29', image: '/www/jpg/ani-29-DwEWWYFQ.jpg', name: '阳光、沙滩、海浪仙人掌', description: '深蓝潮汐沿着金色海岸缓缓推进，浪花、阳光与仙人掌交织出夏日海滨。', labels: ['海岸', '潮汐', '沙滩', '度假'] },
  { id: 'ani-30', image: '/www/jpg/ani-30-CO_-sYhx.jpg', name: '霓虹聚变', description: '绚丽霓虹能量从四周汇聚，在中心凝成光核，随后化作光流扩散。', labels: ['赛博', '霓虹', '聚变', '未来'] },
  { id: 'ani-31', image: '/www/jpg/ani-31-CbDV9Y58.jpg', name: '蓝色蔷薇', description: '蓝色蔷薇花心如月白光芒缓缓呼吸，层叠花瓣聚拢又舒展。', labels: ['蓝色蔷薇', '月光白心', '聚拢绽放', '优雅梦幻'] },
  { id: 'ani-32', image: '/www/jpg/ani-32-DzznOOkG.jpg', name: '灵焰小猫', description: '赤焰与熔金火光奔涌交织，勾勒灵焰小猫跃动前行的轮廓。', labels: ['灵焰小猫', '赤金烈焰', '火浪翻卷', '炽热灵动'] },
  { id: 'ani-33', image: '/www/jpg/ani-33-CaQKDPia.jpg', name: '银河列车', description: '银河深蓝与星云青辉铺展，光之列车沿银河轨道穿行并释放彩虹尾迹。', labels: ['银河列车', '静谧星海', '彩虹轨迹', '梦幻宇宙'] },
  { id: 'ani-34', image: '/www/jpg/ani-34-CjRLjHpf.jpg', name: '青叶龙吟', description: '碧波江河与青翠叶影在流光中交织，勾勒端午节庆画卷。', labels: ['青叶龙吟', '龙舟竞渡', '粽香流光', '端午雅韵'] },
  { id: 'ani-35', image: '/www/jpg/ani-35-DeaD6AZQ.jpg', name: '怦然心动', description: '鲜红爱心伴随双重心跳绽放，情感能量扩散后化作湖面波光。', labels: ['Lub-Dub', '爱心湖面', '能量回流', '浪漫循环'] },
  { id: 'ani-36', image: '/www/jpg/ani-36-C9OMxqYg.jpg', name: '夏日滚瓜', description: '翠绿西瓜圆球轻快滚入，切片弹跃而出，定格盛夏清凉心情。', labels: ['夏日滚瓜', '西瓜切片', '清甜弹跃', '沁爽循环'] },
  { id: 'ani-37', image: '/www/jpg/ani-37-NUxYYkSa.jpg', name: '海盐汽水', description: '明亮柠檬黄汽水托举雪白泡沫上涌，清爽气泡释放夏日清凉感。', labels: ['海盐汽水', '柠檬气泡', '泡沫流淌', '清爽循环'] },
];
