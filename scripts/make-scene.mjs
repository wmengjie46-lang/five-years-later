// 生成全站背景场景图（SPEC 补充 v1.18）：用 .env 里的 IMAGE_* 配置调一次真实接口，存到 public/scenes/。
// 场景图是静态素材，生成一次后跟代码一起发布，用户访问时不再调用图片接口。
// 不打印 key。
//
// 用法：npm run make:scene -- journey      （可选：journey、dusk、desk、bridge，不写就全部生成）
import 'dotenv/config'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { loadConfig } from '../functions/config.mjs'
import { generateImage, imageBytes } from '../functions/image.mjs'

// 柔和版（SPEC 补充 v1.19）：第一版太鲜艳，看久了累。改成低饱和、带雾感的淡彩，像水彩绘本。
const COMMON = '画面里没有人物，没有任何文字、字母和标志。整体低饱和度、柔和、有一层薄薄的雾气，对比度低，没有刺眼的高光和大面积的亮粉色；配色是奶油白、雾粉、灰紫、浅鼠尾草绿和淡淡的暖米色。淡彩水彩绘本的质感，笔触轻柔，留白多，安静、舒服、看久了不累，像一本温柔的绘本的扉页。'

// 开场动画用（SPEC 补充 v1.30）：和樱花河道（public/scenes/sakura.jpg，用户提供）同一种日系动画背景画风。
const ANIME = '画面里没有人物，没有任何可以读出来的文字、字母和标志。日系动画电影的背景美术风格，干净的线条和平涂上色，柔和的粉色、天蓝色、奶白色为主，光线明亮温柔，细节丰富但不杂乱。'

const SCENES = {
  // 序章镜 2～4：很多年后的书桌，一本旧日程本翻开，满页划掉又重写的计划。
  desk: `一幅宽幅插画，从正上方俯视一张靠窗的木书桌。桌子中间摊开一本旧的纸质日程本，纸页微微泛黄，左右两页都写满了手写的计划，很多行被横线划掉又在旁边重写，字迹是看不清内容的潦草线条和涂改。日程本旁边有一支笔、一个马克杯和几片从窗外飘进来的樱花花瓣。午后的阳光从画面一侧斜照进来，在桌面上投下窗框的影子。日程本放在画面正中，四周留出安静的桌面。${ANIME}`,
  // 第三幕：樱花河道的尽头，一座小石桥。
  bridge: `一幅宽幅风景插画。樱花河道的尽头，一座小小的拱形石桥横跨在平静的河面上，桥上空无一人，两岸是盛开的樱花树和低矮的木房子，河面倒映着樱花和天空，水面漂着花瓣。傍晚前的光，天空是很浅的蓝色到淡粉色的渐变，有几朵蓬松的白云。石桥放在画面中间偏下，桥的上方留出大片天空。${ANIME}`,

  // 主场景：从现在的校园出发，一条小路通向远处的“五年后”。
  journey: `一幅宽幅的风景插画，构图开阔。淡淡的晨光，天空是很浅的奶油色到灰紫色的渐变，几朵轻薄的云。近处一条浅色的石板小路，两旁是低矮的、颜色很淡的花草；路边立着一块空白的木制路牌。小路弯弯地穿过一座有钟楼的大学小镇、一片花田和一座小石桥，通向远处山丘上一座被薄雾笼着、透着暖光的城市。天空里有一两只很小的、颜色很淡的热气球。画面上方三分之一留出安静的天空。${COMMON}`,
  // 序章：傍晚的同一条路，远处的城市亮着灯。
  dusk: `一幅宽幅的风景插画，构图开阔。傍晚，天空是柔和的灰蓝到灰紫色的渐变，地平线上留着一抹很淡的杏色余晖，天上有几颗淡淡的星星。一条泛着微光的浅色小路从画面下方延伸出去，穿过安静的花田和一座有钟楼的大学小镇，通向远处山丘上一座亮着暖黄小灯的城市。空中有一两只亮着灯的小热气球。画面中间留出大片安静的天空。${COMMON}`,
}

const wanted = process.argv.slice(2).filter((name) => !name.startsWith('-'))
const names = wanted.length ? wanted : Object.keys(SCENES)
const unknown = names.filter((name) => !SCENES[name])
if (unknown.length) {
  console.error(`不认识的场景：${unknown.join('、')}。可选：${Object.keys(SCENES).join('、')}`)
  process.exit(1)
}

const base = loadConfig((name) => process.env[name])
if (!base.image.configured) {
  console.error('.env 里的 IMAGE_* 还没配好。')
  process.exit(1)
}
// 背景要宽、要清楚；只是生成一次的素材，可以多等一会儿。
const config = { ...base, image: { ...base.image, size: process.env.SCENE_SIZE || '2560x1440', timeoutMs: 120000 } }

const outDir = join('public', 'scenes')
await mkdir(outDir, { recursive: true })

for (const name of names) {
  const started = Date.now()
  const result = await generateImage(config, { prompt: SCENES[name] })
  const seconds = ((Date.now() - started) / 1000).toFixed(1)
  if (result.error) {
    console.error(`✗ ${name}：${result.error}（${seconds}s）`)
    continue
  }
  const ext = result.image.mime === 'image/png' ? 'png' : 'jpg'
  const file = join(outDir, `${name}.${ext}`)
  await writeFile(file, imageBytes(result.image.base64))
  console.log(`✓ ${name}：${file}（${seconds}s）`)
}
