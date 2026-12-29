# 音樂插槽（給 Suno 用）

遊戲現在的聲音全部是程式即時合成的（環境音、緊張層、心跳、追逐鼓點、七十幾種音效），不放任何音樂檔也能玩。
要換成 Suno 做的曲子，只要把檔案放進這個資料夾，再把檔名填進 `tracks.json` 對應的插槽，重新整理就會生效：
有填的插槽播檔案（淡入 1.2 秒、淡出 0.6 秒），合成的底噪會自動壓低；沒填的維持合成的。

## 接上的方法

```bash
node tools/music.mjs check                       # 看哪些插槽已經有曲子
node tools/music.mjs set hush.chase ~/Downloads/chase.mp3   # 把檔案複製進 music/，並填進 tracks.json
node tools/music.mjs clear hush.chase            # 拿掉，回到合成的
```

也可以直接手改 `tracks.json`，值可以是這個資料夾裡的檔名，或一個 https 網址。
`suno.json` 是同一份清單的機器可讀版（插槽、曲名、Style、段落結構），之後接上 Suno 的 Connector 時，
照著這份清單逐首生成、下載成 `music/<插槽>.mp3`，再跑一次 `tools/music.mjs set` 就完成了。

## 插槽什麼時候播

| 插槽 | 什麼時候 | 建議長度 |
|---|---|---|
| `lobby` | 大廳選片時循環 | 2:00–3:00，可循環 |
| `hush.calm` | 《噤聲》平常探索時循環。要非常安靜，玩家得聽得到腳步聲 | 3:00 左右，可循環 |
| `hush.chase` | 聽者開始追人時切過來，甩掉後 4 秒切回去 | 1:30–2:00，可循環，開頭不要鋪陳、第一拍就進 |
| `songsha.calm` | 《送煞》調查時循環 | 3:00 左右，可循環 |
| `songsha.hunt` | 鬼現形追人時切過來 | 1:30 左右，可循環，第一拍就進 |
| `songsha.ritual` | 定名之後、守三個火盆的最後關頭 | 2:00 左右，可循環 |
| `tag.calm` | 《鬼抓人》平常時循環 | 2:30 左右，可循環 |
| `tag.chase` | 鬼現形撲人時切過來 | 1:30 左右，可循環，第一拍就進 |
| `metro.calm` | 《末班車》沒有屍潮時循環。要聽得到遠處的嘶吼和槍聲的回音 | 3:00 左右，可循環 |
| `metro.horde` | 屍潮衝過來、玩家開槍時切過來，清掉後切回去 | 1:30–2:00，可循環，第一拍就進 |
| `mall.calm` | 《別眨眼》平常循環。太安靜反而不對勁的那種 | 3:00 左右，可循環 |
| `mall.near` | 假人貼到很近、有人快撐不住時切過來 | 1:30 左右，可循環 |
| `vigil.calm` | 《守靈》守夜時循環。要有靈堂的感覺，但不要用任何現成的誦經旋律 | 3:00 左右，可循環 |
| `vigil.rise` | 往生者坐起來、離開棺木時切過來，請回去之後切回去 | 1:30 左右，可循環，第一拍就進 |
| `mine.calm` | 《坑底》下坑採礦時循環。要有深度和壓迫感 | 3:00 左右，可循環 |
| `mine.chase` | 燈快沒電、有東西從黑暗裡撲出來時切過來 | 1:30–2:00，可循環，第一拍就進 |
| `camp.calm` | 《活口》找零件時循環。八零年代營地殺人片的感覺 | 3:00 左右，可循環 |
| `camp.chase` | 殺人魔追人時切過來，甩掉後切回去 | 1:30–2:00，可循環，第一拍就進 |
| `mole.calm` | 《內鬼》平常循環。冷、空、互相猜忌 | 3:00 左右，可循環 |
| `mole.dark` | 停電的那十幾秒切過來：看不見，只聽得到 | 1:00–1:30，可循環，第一拍就進 |
| `win` | 過關結算時播一次，不循環 | 20–30 秒，自然收尾 |
| `lose` | 全滅結算時播一次，不循環 | 15–20 秒，自然收尾 |

切換規則：追逐／起煞一開始就立刻切到對應的曲子；結束後要連續平靜 4 秒才切回去，避免一直來回切。
《送煞》開壇時用 `songsha.ritual`，優先於起煞。
後六部都是兩首：平常一首，出事一首（`horde` 屍潮、`near` 假人貼近、`rise` 她起來了、`chase` 被追、`dark` 停電）。

## 給 Suno 的提示詞

每一首都用 Custom 模式、勾 Instrumental。`Style of Music` 貼 Style 那一段，`Lyrics` 貼段落結構那一段（只有段落標記，沒有歌詞）。
曲名隨意，下面的曲名只是方便對照。

### `lobby`　午夜場・片頭

用途：大廳選片時循環（2:00–3:00，可循環）

Style of Music：

```
slow eerie cinematic horror title theme, detuned music box melody over low sustained cello drone, distant temple bell, vinyl crackle, 1980s Taiwanese horror film score feeling, minor key, 60 bpm, sparse, lots of silence, instrumental, no vocals, no drums
```

Lyrics（段落結構）：

```
[Intro: lone music box, tape hiss]
[Theme A: music box + low cello drone]
[Theme B: add distant bell and bowed cymbal swells]
[Theme A return, thinner]
[Outro: music box slows down and stops]
```

### `hush.calm`　噤聲・潛行

用途：《噤聲》平常探索時循環。要非常安靜，玩家得聽得到腳步聲（3:00 左右，可循環）

Style of Music：

```
dark ambient horror underscore, abandoned sanatorium, almost silent, very low sub-bass drone, sparse prepared piano notes with long reverb, faint fluorescent light hum, distant metallic creaks, breath-like pads, no rhythm, no melody, no drums, 50 bpm, instrumental, minimal, tense
```

Lyrics（段落結構）：

```
[Ambient bed: sub drone and room tone]
[Sparse single piano notes, far apart]
[Faint high string harmonics, barely audible]
[Return to drone only]
```

### `hush.chase`　噤聲・追獵

用途：聽者開始追人時切過來，甩掉後 4 秒切回去（1:30–2:00，可循環，開頭不要鋪陳、第一拍就進）

Style of Music：

```
relentless horror chase cue, pounding low toms and taiko, heartbeat kick drum, frantic col legno strings and tremolo violins, dissonant brass stabs, rising shepard tone, no melody, 150 bpm, aggressive, claustrophobic, instrumental, starts immediately at full intensity
```

Lyrics（段落結構）：

```
[Full intensity from first beat: drums + col legno strings]
[Brass stabs and risers]
[Breakdown 4 bars: only heartbeat kick and high string cluster]
[Full intensity again]
[No ending, loopable]
```

### `songsha.calm`　送煞・古厝

用途：《送煞》調查時循環（3:00 左右，可循環）

Style of Music：

```
unsettling Taiwanese folk horror ambience, old courtyard house at night, sparse nanguan pipa plucks, wooden fish ticks, very distant suona, low drone, wind through bamboo, small hand bell, pentatonic minor but dissonant, 55 bpm, lots of space, instrumental, no vocals, no drums
```

Lyrics（段落結構）：

```
[Wind and low drone]
[Sparse pipa plucks, irregular]
[Wooden fish ticking slowly, distant suona phrase]
[Hand bell, then silence]
[Drone returns]
```

### `songsha.hunt`　送煞・起煞

用途：鬼現形追人時切過來（1:30 左右，可循環，第一拍就進）

Style of Music：

```
terrifying Taiwanese funeral procession percussion gone wrong, crashing gongs and cymbals, shrieking suona glissando, pounding ritual drums, distorted and chaotic, sudden stops and restarts, 140 bpm, horror chase, instrumental, no vocals
```

Lyrics（段落結構）：

```
[Immediate: gong crash, drums at full speed]
[Suona shrieks over cymbals]
[Sudden 2-beat silence]
[Everything slams back in, faster]
[Loopable, no outro]
```

### `songsha.ritual`　送煞・開壇

用途：定名之後、守三個火盆的最後關頭（2:00 左右，可循環）

Style of Music：

```
Taoist exorcism ritual music, driving beiguan drums and gongs, ritual hand bell rhythm, low wordless male choir drone, building intensity, solemn and desperate, heroic but full of dread, 120 bpm, cinematic, instrumental, no lyrics
```

Lyrics（段落結構）：

```
[Ritual bell and single drum, steady]
[Add gongs and low choir drone]
[Build: faster drums, cymbals]
[Peak: full ensemble]
[Drop back to bell and drum, loopable]
```

### `tag.calm`　鬼抓人・夜晚的學校

用途：《鬼抓人》平常時循環（2:30 左右，可循環）

Style of Music：

```
creepy empty elementary school at night, detuned upright piano playing a slow original nursery-rhyme-like motif, toy music box, tape hiss, distant echoing hallway, soft rain on windows, 70 bpm, sparse, childlike but wrong, instrumental, no vocals, no drums
```

Lyrics（段落結構）：

```
[Detuned piano motif, alone]
[Music box doubles the motif an octave up, slightly out of time]
[Long pause with room tone]
[Motif again, one wrong note]
```

### `tag.chase`　鬼抓人・鬼來了

用途：鬼現形撲人時切過來（1:30 左右，可循環，第一拍就進）

Style of Music：

```
sinister playful hide-and-seek chase music, fast pizzicato strings, toy piano ostinato, accelerating kick drum, eerie wordless children choir la-la, woodblock ticking like a countdown, 160 bpm, mischievous and frightening, instrumental, no lyrics
```

Lyrics（段落結構）：

```
[Immediate: pizzicato ostinato + woodblock]
[Add kick and toy piano]
[Wordless children choir enters]
[Stop-time bar: only woodblock]
[Full again, loopable]
```

### `win`　天亮了

用途：過關結算時播一次，不循環（20–30 秒，自然收尾）

Style of Music：

```
short film score ending cue, relief after horror, warm strings slowly resolving to a major chord, soft piano, one last uneasy low note underneath, dawn light, 60 bpm, instrumental, about 25 seconds, clear ending
```

Lyrics（段落結構）：

```
[Strings swell and resolve]
[Soft piano phrase]
[Final chord with uneasy low note, fade out]
```

### `lose`　沒有人出來

用途：全滅結算時播一次，不循環（15–20 秒，自然收尾）

Style of Music：

```
short horror failure sting, low brass swell, reversed piano, single huge gong hit, long dark reverb tail into silence, instrumental, about 18 seconds, clear ending
```

Lyrics（段落結構）：

```
[Low brass swell]
[Reversed piano rising]
[Gong hit, long tail, silence]
```

## 出檔的注意事項

- 格式：MP3（128–192 kbps 就夠）或 WAV。放在 Claude 作品頁上時，每個檔案盡量壓在 3 MB 以內。
- 循環的曲子：把開頭的空白剪掉；追逐類的曲子第一拍就要有聲音，因為是在被追的那一瞬間切進來的。
- 響度：整首壓在大約 -16 LUFS，潛行類（`hush.calm`、`songsha.calm`、`tag.calm`）再小 3–4 dB——玩家要聽得到腳步聲和怪物的聲音。
- 調性不用互相配合：每個插槽之間是淡出再淡入，不會疊在一起。
- 版權：Suno 產出的曲子能不能商用，取決於產生當下的訂閱方案，上架前請再確認一次。

### `metro.calm`　末班車・停電的車廂

用途：《末班車》沒有屍潮時循環。要聽得到遠處的嘶吼和槍聲的回音（3:00 左右，可循環）

Style of Music：

```
dark ambient survival horror underscore, dead subway tunnel, deep sub-bass rumble like a distant train, metallic resonances and rail squeals stretched into drones, sparse low piano notes, electrical buzz, faint air raid siren far away, no melody, no drums, 50 bpm, cold, industrial, instrumental
```

Lyrics（段落結構）：

```
[Tunnel room tone and sub rumble]
[Bowed metal and rail squeal swells]
[Single low piano notes, far apart]
[Distant siren, fades]
[Back to rumble, loopable]
```

### `metro.horde`　末班車・屍潮

用途：屍潮衝過來、玩家開槍時切過來，清掉後切回去（1:30–2:00，可循環，第一拍就進）

Style of Music：

```
aggressive industrial horror action cue, distorted synth bass ostinato, pounding metallic percussion and anvil hits, tremolo strings in clusters, rising brass braams, glitchy rhythmic noise, 140 bpm, relentless, panicked, instrumental, starts immediately at full intensity, no melody
```

Lyrics（段落結構）：

```
[Full intensity: distorted bass ostinato + metal percussion]
[String clusters and braams]
[Breakdown 4 bars: heartbeat kick + breathing noise]
[Full intensity, higher strings]
[No ending, loopable]
```

### `mall.calm`　別眨眼・打烊的百貨

用途：《別眨眼》平常循環。太安靜反而不對勁的那種（3:00 左右，可循環）

Style of Music：

```
uncanny liminal horror ambience, empty department store after closing, warped slowed-down easy listening muzak heard from far away through a broken ceiling speaker, tape wobble, long reverb, low room hum, occasional single celesta note, no drums, 60 bpm, hollow, nostalgic but wrong, instrumental
```

Lyrics（段落結構）：

```
[Room hum and ventilation]
[Distant warped muzak phrase, detuned, cuts out]
[Silence with faint escalator clunk rhythm]
[Muzak returns slower and lower]
[Hum only, loopable]
```

### `mall.near`　別眨眼・它們動了

用途：假人貼到很近、有人快撐不住時切過來（1:30 左右，可循環）

Style of Music：

```
psychological horror tension cue, high sustained violin harmonics that slowly detune, porcelain and glass creaks, ticking mechanical clockwork that speeds up, sudden silences, low heartbeat pulse, whispering air, no melody, no drums, 70 bpm feeling, suffocating, instrumental
```

Lyrics（段落結構）：

```
[High string cluster, very quiet]
[Clockwork ticking enters, heartbeat under it]
[Ticking accelerates, strings bend upward]
[Sudden one-bar silence]
[Cluster returns louder, loopable]
```

### `vigil.calm`　守靈・懷恩堂

用途：《守靈》守夜時循環。要有靈堂的感覺，但不要用任何現成的誦經旋律（3:00 左右，可循環）

Style of Music：

```
Taiwanese funeral parlor night ambience, slow wooden fish ticks and a single brass bowl bell with very long decay, low male drone hum without words, faint rain on a tin roof, old fluorescent light buzz, sparse guzheng harmonics, 48 bpm, solemn, cold, lots of silence, instrumental, no vocals with lyrics, no drums
```

Lyrics（段落結構）：

```
[Rain and light buzz]
[Wooden fish, slow and even]
[Bowl bell rings once, long decay]
[Low wordless hum swells and fades]
[Wooden fish alone, loopable]
```

### `vigil.rise`　守靈・起來了

用途：往生者坐起來、離開棺木時切過來，請回去之後切回去（1:30 左右，可循環，第一拍就進）

Style of Music：

```
Taiwanese folk horror panic cue, shrill suona wails bending out of tune, frantic wooden fish and small gongs speeding up, low taiko hits, dissonant string glissandi, reversed bell swells, 132 bpm, ritual gone wrong, terrifying, instrumental, starts at full intensity
```

Lyrics（段落結構）：

```
[Suona scream + gong hit on the first beat]
[Frantic wooden fish and string glissandi]
[Breakdown 4 bars: single bowl bell and breath]
[Full intensity again, suona higher]
[No ending, loopable]
```

### `mine.calm`　坑底・昇福坑

用途：《坑底》下坑採礦時循環。要有深度和壓迫感（3:00 左右，可循環）

Style of Music：

```
deep underground mine horror ambience, very low earth rumble, slow dripping water with long cave reverb, creaking timber supports, distant pickaxe echoes with irregular rhythm, breathy bass flute tones, occasional falling pebbles, no melody, no drums, 45 bpm, claustrophobic, heavy air, instrumental
```

Lyrics（段落結構）：

```
[Earth rumble and drips]
[Timber creaks, far pickaxe echoes]
[Low breath-like tone swells]
[Pebbles fall, silence]
[Rumble only, loopable]
```

### `mine.chase`　坑底・燈滅了

用途：燈快沒電、有東西從黑暗裡撲出來時切過來（1:30–2:00，可循環，第一拍就進）

Style of Music：

```
creature horror chase cue, fast scraping string col legno and bone-like percussion clatter, deep subterranean drum hits, growling low brass clusters, shrieking high woodwind flutters, irregular 7/8 pulse, 150 bpm, feral, suffocating, instrumental, starts immediately, no melody
```

Lyrics（段落結構）：

```
[Full intensity: clattering percussion + low brass growl]
[Shrieking woodwind flutters]
[Breakdown 4 bars: only scraping and one heartbeat]
[Full intensity again]
[No ending, loopable]
```

### `camp.calm`　活口・碧湖營地

用途：《活口》找零件時循環。八零年代營地殺人片的感覺（3:00 左右，可循環）

Style of Music：

```
1980s slasher film night ambience score, slow analog synthesizer pads, lonely pulsing synth bass note, distant loon and crickets, gentle lake water, eerie high sine lead playing two notes, tape saturation, 70 bpm, quiet dread, summer camp at night, instrumental, no drums
```

Lyrics（段落結構）：

```
[Crickets and lake water]
[Slow analog pad chords, minor]
[Pulsing single bass note enters]
[Two-note high lead, far apart]
[Pads only, loopable]
```

### `camp.chase`　活口・他看到你了

用途：殺人魔追人時切過來，甩掉後切回去（1:30–2:00，可循環，第一拍就進）

Style of Music：

```
1980s slasher chase theme, driving analog synth arpeggio in 5/4, stabbing staccato synth strings, pounding drum machine toms, shrieking dissonant string hits, breathy rhythmic vocal-like synth chops, 148 bpm, relentless, retro horror, instrumental, starts at full intensity
```

Lyrics（段落結構）：

```
[Full intensity: arpeggio + tom pattern]
[Staccato string stabs]
[Breakdown 4 bars: arpeggio alone, filtered]
[Full intensity, higher octave]
[No ending, loopable]
```

### `mole.calm`　內鬼・北峰測候所

用途：《內鬼》平常循環。冷、空、互相猜忌（3:00 左右，可循環）

Style of Music：

```
antarctic research station paranoia score, slow minimal synth bass heartbeat pulse two notes repeating, cold sustained string pads, howling wind outside, distant radio static and morse beeps, sparse glassy piano, 60 bpm, isolated, distrustful, restrained, instrumental, no drums
```

Lyrics（段落結構）：

```
[Wind and radio static]
[Two-note bass pulse, steady]
[Cold string pad swells over the pulse]
[Single glassy piano notes]
[Pulse alone, loopable]
```

### `mole.dark`　內鬼・停電

用途：停電的那十幾秒切過來：看不見，只聽得到（1:00–1:30，可循環，第一拍就進）

Style of Music：

```
blackout horror tension cue, sub-bass drop then near silence, close breathing textures, wet organic squelches and tendon creaks, high whining feedback tone slowly rising, irregular deep heartbeat, sudden metallic bangs far away, no melody, no drums, 80 bpm feeling, blind panic, instrumental
```

Lyrics（段落結構）：

```
[Power-down sub drop, then silence]
[Breathing and heartbeat]
[Wet organic sounds approach, feedback tone rises]
[Metallic bang, silence]
[Heartbeat again, loopable]
```
