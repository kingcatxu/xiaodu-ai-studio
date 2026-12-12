# 小都商业短剧系列与常驻角色

## 选题和开拍

首页输入框中的「单集 / 系列」可以选系列、看人物关系和推荐搭档，也能从一部已经写好的作品续写。《合伙人翻脸现场》包含十集备选故事线。保留“单集创作”即可自由写作。

“灵感参考”每批请求六个创作点，切换筛选后按按钮重新生成。只在当前页面内存中保留，刷新或换批即丢弃。用户主动采用并发送后，创作要求才会进入作品。混合批次长期参考下列比例，不读取或追踪用户的浏览记录。

|方向|比重|系列|
|---|---:|---|
|法律与经营|25%|老板，这事可大了、老板和员工的博弈|
|盈亏与经营|25%|老板的亏钱日记、高手是怎么算账的、同一件事，两种结局|
|合伙与人情|20%|合伙人翻脸现场、一家人的生意、如果你是老板|
|悬疑与反转|15%|生意场上的局、小都查账|
|创业与成长|10%|公司倒闭前30天、从负债到翻身|
|专业解读|5%|行业里的秘密|

## 怎样续写

1. 在「作品」中打开「系列设定」，按需填写本集已发生的事、未收回的伏笔，各限 600 字。保存笔记单独校验版本，不改成片和台词。
2. 点「续写下一集」，创建新草稿。没有系列的旧作也可以直接选一个系列续写。不会自动发起文本、音频或视频生成。
3. 《同一件事，两种结局》续作先选择延续甲或乙。每个分支只读直系前作。结构化剧本中两条后果用不同的 payoff 标记，中间用 bridge 标记回到原点，镜头标记 scene_cut。缺少关键结构时在故事质量检查里给出提醒。
4. 前情回顾结合作者笔记、选角、实际对白节选、铺垫、转折和结局。最近的前作优先，最多追溯 12 集，合计限制约 9300 字符。前作被删除或关联失效时停止读取，恢复后可重新获取。跨工作区导入将解除原来的前作编号。
5. 已拍摄的事实以作者核对过的本集笔记为准。长剧或双线情节尤其建议把最终选择写进笔记。没有结构标记的旧稿可能同时包含两种结局，续作将用所选结局指导编剧。生成后仍需审片。

## 角色与核验

原有 18 人和七位新角色都有角色关系、表演档案与配音参数。可在「我的素材」中搜姓名、职业或机构通称。角色均为原创虚构，制服采用无真实机关标志的设计。劳动监察、社保经办分别由秦老师、苏老师承担。参考[深圳市人社局劳动保障监察职责](https://hrss.sz.gov.cn/zmhd/xfjc/jc/content/post_1991565.html)和[深圳市市场监管局直属机构](https://amr.sz.gov.cn/xxgk/jgzns/zsjg/index.html)。

涉及政策和处罚的内容，规则检查只提示部分明确断言，不能自动核实事实。应复核适用地区、日期、主体与来源。演员的对白不构成真实机关意见。

新角色的音色按[豆包 3.0 音色列表](https://docs.volcengine.com/docs/doubao-voice/voice-list-3-0-1?lang=zh)和[豆包 2.0 音色列表](https://docs.volcengine.com/docs/doubao-voice/tone-list-3?lang=zh)配置。罗科长、沈警官使用 2.0，其余五人使用 3.0。运行前需保证对应服务可用。没有使用站点的密钥制作样片或试听。

## 美术资产

七位常驻角色使用内置 imagegen 制作，单人透明 PNG 各 1024 × 1536。参考图为小都和宋然的定妆照，沿用电影感三维动画风格。运行 `node scripts/cast-book.mjs` 可重新生成 25 人离线表演手册。

### 顾老师

`assets/seed/actors/guests/taxGu.png`

Create ONE entirely new original adult for the same film as the supplied two style references. The input characters illustrate rendering, stylization, proportions, materials and lighting only. Give this new person a unique face silhouette, hairstyle, posture and wardrobe, no copying their identities. Ms Gu, 38, Chinese taxpayer service counselor. Medium height, pear-shaped face, fine oval silver eyeglasses, a precise low dark bun with one loose curl, friendly level gaze. Powder blue button-up shirt under fitted deep navy sleeveless knitted waistcoat, straight slate dress trousers, navy loafers. Her smile is quiet and welcoming. A feature-quality cinematic 3D animated movie character reference, expressive dimensional sculpted face, appealing slightly oversized head, large luminous brown eyes with sculpted upper lids, stylized brows, soft rounded forms, velvety subsurface skin, carefully groomed dimensional hair, cloth seam and weave detail. Clearly stylized animation, about six heads tall, mature natural proportions. One centered full body portrait head to toe, mild three-quarter pose, looks at camera, calm with both relaxed arms down, empty hands visible, balanced feet slightly apart. Both shoes and entire hair fully visible inside frame with breathing room 4% above and below. 2:3 vertical, soft warm upper-left key and soft edge light. True transparent background, isolated clean alpha silhouette. No floor or shadows. No text, agencies' insignia, badges, emblems, hats, logos, lanyards, decorations, symbols, lettering, photo realism, or other people.

### 罗科长

`assets/seed/actors/guests/marketLuo.png`

Create ONE entirely new original adult for the same film as the supplied two style references. The input characters illustrate rendering, stylization, proportions, materials and lighting only. Give this new person a unique face silhouette, hairstyle, posture and wardrobe, no copying their identities. Mr Luo, 45, Chinese local business registration officer. Average stature and a touch stout, full cheeks, short neatly side-combed black hair and salt-and-pepper temples, heavy soft eyebrows and a good-natured half smile. Structured charcoal-blue stand collar zip jacket slightly open over a crisp white collared shirt, dark gray pants and brown derby shoes. A feature-quality cinematic 3D animated movie character reference, expressive dimensional sculpted face, appealing slightly oversized head, large luminous brown eyes with sculpted upper lids, stylized brows, soft rounded forms, velvety subsurface skin, carefully groomed dimensional hair, cloth seam and weave detail. Clearly stylized animation, about six heads tall, mature natural proportions. One centered full body portrait head to toe, mild three-quarter pose, looks at camera, calm with both relaxed arms down, empty hands visible, balanced feet slightly apart. Both shoes and entire hair fully visible inside frame with breathing room 4% above and below. 2:3 vertical, soft warm upper-left key and soft edge light. True transparent background, isolated clean alpha silhouette. No floor or shadows. No text, agencies' insignia, badges, emblems, hats, logos, lanyards, decorations, symbols, lettering, photo realism, or other people.

### 沈警官

`assets/seed/actors/guests/policeShen.png`

Create ONE entirely new original adult for the same film as the supplied two style references. The input characters illustrate rendering, stylization, proportions, materials and lighting only. Give this new person a unique face silhouette, hairstyle, posture and wardrobe, no copying their identities. Officer Shen, 33, a Chinese male community police officer, tall athletic but approachable, clean short black crew cut, slender angular cheekbones, reassuring brown eyes. Light sky-blue short sleeved uniform shirt with plain dark navy shoulder tabs and neat breast pockets, a basic black belt, deep navy work trousers, black lace-up duty shoes. Bare head, dressed for community service. No official insignia, no gear, no props. A feature-quality cinematic 3D animated movie character reference, expressive dimensional sculpted face, appealing slightly oversized head, large luminous brown eyes with sculpted upper lids, stylized brows, soft rounded forms, velvety subsurface skin, carefully groomed dimensional hair, cloth seam and weave detail. Clearly stylized animation, about six heads tall, mature natural proportions. One centered full body portrait head to toe, mild three-quarter pose, looks at camera, calm with both relaxed arms down, empty hands visible, balanced feet slightly apart. Both shoes and entire hair fully visible inside frame with breathing room 4% above and below. 2:3 vertical, soft warm upper-left key and soft edge light. True transparent background, isolated clean alpha silhouette. No floor or shadows. No text, agencies' insignia, badges, emblems, hats, logos, lanyards, decorations, symbols, lettering, photo realism, or other people.

### 高队长

`assets/seed/actors/guests/cityGao.png`

Create ONE entirely new original adult for the same film as the supplied two style references. The input characters illustrate rendering, stylization, proportions, materials and lighting only. Give this new person a unique face silhouette, hairstyle, posture and wardrobe, no copying their identities. Captain Gao is a decisive Chinese female city management field coordinator, 40, sturdy athletic build, warm tan face, raised arch in one eyebrow, black hair pulled into a high ponytail. Blue-grey fitted field jacket with narrow lime reflective shoulder strips, plain darker blue practical cargo trousers and flat black working shoes. Easy confident smile. A feature-quality cinematic 3D animated movie character reference, expressive dimensional sculpted face, appealing slightly oversized head, large luminous brown eyes with sculpted upper lids, stylized brows, soft rounded forms, velvety subsurface skin, carefully groomed dimensional hair, cloth seam and weave detail. Clearly stylized animation, about six heads tall, mature natural proportions. One centered full body portrait head to toe, mild three-quarter pose, looks at camera, calm with both relaxed arms down, empty hands visible, balanced feet slightly apart. Both shoes and entire hair fully visible inside frame with breathing room 4% above and below. 2:3 vertical, soft warm upper-left key and soft edge light. True transparent background, isolated clean alpha silhouette. No floor or shadows. No text, agencies' insignia, badges, emblems, hats, logos, lanyards, decorations, symbols, lettering, photo realism, or other people.

### 林律师

`assets/seed/actors/guests/lawyerLin.png`

Create ONE entirely new original adult for the same film as the supplied two style references. The input characters illustrate rendering, stylization, proportions, materials and lighting only. Give this new person a unique face silhouette, hairstyle, posture and wardrobe, no copying their identities. Lin is a sharp and perceptive Chinese female business lawyer, 36, slightly tall and poised, angular heart-shaped face, long softly waved dark chestnut hair worn over one shoulder, side part, a pair of discreet pearl stud earrings. Elegant emerald-green tailored pantsuit over an ivory silk blouse, matching dark green trousers, black low block heel pumps. Thoughtful slightly lifted eyebrow and poised half smile. A feature-quality cinematic 3D animated movie character reference, expressive dimensional sculpted face, appealing slightly oversized head, large luminous brown eyes with sculpted upper lids, stylized brows, soft rounded forms, velvety subsurface skin, carefully groomed dimensional hair, cloth seam and weave detail. Clearly stylized animation, about six heads tall, mature natural proportions. One centered full body portrait head to toe, mild three-quarter pose, looks at camera, calm with both relaxed arms down, empty hands visible, balanced feet slightly apart. Both shoes and entire hair fully visible inside frame with breathing room 4% above and below. 2:3 vertical, soft warm upper-left key and soft edge light. True transparent background, isolated clean alpha silhouette. No floor or shadows. No text, agencies' insignia, badges, emblems, hats, logos, lanyards, decorations, symbols, lettering, photo realism, or other people.

### 秦老师

`assets/seed/actors/guests/laborQin.png`

Create ONE entirely new original adult for the same film as the supplied two style references. The input characters illustrate rendering, stylization, proportions, materials and lighting only. Give this new person a unique face silhouette, hairstyle, posture and wardrobe, no copying their identities. Mr Qin is a mature Chinese male labor standards inspector, 43, sturdy build, short tidy black hair slightly receding with a high forehead, dark square frame glasses, a wide defined jaw, soft sincere expression. Warm khaki twill field jacket over muted deep teal polo, dark brown straight pants and rugged brown leather shoes. Quiet, patient manner. A feature-quality cinematic 3D animated movie character reference, expressive dimensional sculpted face, appealing slightly oversized head, large luminous brown eyes with sculpted upper lids, stylized brows, soft rounded forms, velvety subsurface skin, carefully groomed dimensional hair, cloth seam and weave detail. Clearly stylized animation, about six heads tall, mature natural proportions. One centered full body portrait head to toe, mild three-quarter pose, looks at camera, calm with both relaxed arms down, empty hands visible, balanced feet slightly apart. Both shoes and entire hair fully visible inside frame with breathing room 4% above and below. 2:3 vertical, soft warm upper-left key and soft edge light. True transparent background, isolated clean alpha silhouette. No floor or shadows. No text, agencies' insignia, badges, emblems, hats, logos, lanyards, decorations, symbols, lettering, photo realism, or other people.

### 苏老师

`assets/seed/actors/guests/socialSu.png`

Create ONE entirely new original adult for the same film as the supplied two style references. The input characters illustrate rendering, stylization, proportions, materials and lighting only. Give this new person a unique face silhouette, hairstyle, posture and wardrobe, no copying their identities. Ms Su, an adult Chinese woman aged 28 who works at a social insurance service desk. Small round face with lively, kind eyes, distinct straight wispy bangs and black hair tied into a high round bun, mint seafoam cardigan buttoned over a white collared shirt, ankle length stone-beige tailored trousers and ivory flat loafers. Bright warm closed-mouth smile, calm competent posture. A feature-quality cinematic 3D animated movie character reference, expressive dimensional sculpted face, appealing slightly oversized head, large luminous brown eyes with sculpted upper lids, stylized brows, soft rounded forms, velvety subsurface skin, carefully groomed dimensional hair, cloth seam and weave detail. Clearly stylized animation, about six heads tall, mature natural proportions. One centered full body portrait head to toe, mild three-quarter pose, looks at camera, calm with both relaxed arms down, empty hands visible, balanced feet slightly apart. Both shoes and entire hair fully visible inside frame with breathing room 4% above and below. 2:3 vertical, soft warm upper-left key and soft edge light. True transparent background, isolated clean alpha silhouette. No floor or shadows. No text, agencies' insignia, badges, emblems, hats, logos, lanyards, decorations, symbols, lettering, photo realism, or other people.
