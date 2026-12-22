# 天使云本地发布工具

使用 Node.js 18 或更新版本，无需安装依赖。在仓库根目录运行。只有首次使用才执行 `node tools/keys.mjs init`，重复执行会保留原密钥。密钥在 `~/.config/tianshiyun/keys.json`，请单独安全备份。口令和解锁链接不可写进仓库、提交说明或自动化日志。

## 每次更新

先同步远端，确认没有其他人同时修改同一份数据。本机明文主副本位于 `~/.local/share/tianshiyun/`。更新 `agent_inbox.json` 的 messages 和 lastReplyAt，以及 `health_log.jsonl` 的结构化记录后运行

```sh
node tools/publish_inbox.mjs && node tools/build_husband.mjs
git add -- agent_inbox.enc.json husband/data.enc.json
git diff --cached --stat
```

只改一份数据时，只运行对应的工具并暂存相应密文。工具会先解密回读校验，再原子替换密文。确认命令成功、暂存区只有预期文件，且有发布授权后再提交和推送

```sh
git commit -m "更新加密手记"
git fetch origin && git rebase origin/main && git push origin HEAD:main
```

若密文冲突，先核对本地主副本与另一位写入者的更新，再基于完整明文重新生成。不要逐行合并密文。旧版本的明文仍然保留在 Git 历史中。

## 健康日志约定

每行一条 JSON。date 使用北京时间 YYYY-MM-DD，kind 可为 diary、checkin、weight、gut、exercise。其他字段缺失时省略。

- 同日 kcal 和 protein 按增量相加。若自动化写入全天累计值，请替换原日记录，避免重复。可填 kcalRange 和 proteinRange 保存全天估算范围。未记全的日期填 partial 为 true，补齐后改为 false。
- weightKg 使用晨重。workoutDay、preSnack、postSnack 为布尔值，表示是否运动、是否练前和练后加餐。晨重和布尔字段取当天最后填写的值。加餐缺失时仅从明确提及相应加餐的 meals 文本补充。
- meals 和 suspectTriggers 为字符串数组。gutLogs 为体感对象数组，含 time、feeling、note，可用 unwell 布尔值覆盖默认判断。未记体感的日期不算作零次。
- weeklySummary 和 weekend 直接写在带日期的行上，取最后提供的值，建议使用文字，null 可清空。只写入计划分享的信息，勿包含真实姓名。
- 预警在生成时按北京时间计算。最近 7 天内出现连续两天热量低于 1500 千卡（部分日和缺失日除外），或最新晨重比 7 天前下降超过 0.5 公斤时提醒。胀气增多暂按最近 7 天至少 3 次、比前 7 天至少增加 2 次且达到两倍计算，前 7 天需有体感记录。
- 看板首次生成时随机生成 PBKDF2 盐，之后沿用以支持设备记忆，每次加密重新生成 IV。共享设备请勿勾选记住，退出时选择“退出并忘记”。

## 周末清单 · 每周三、周五

1. 同步远端后，按北京时间核实周六、周日与活动官网最新场次。按展期、季节活动、单日演出分别写条目，不连续的场次拆成不同 ID。没有可靠日期或来源时只留常驻景点。不要将出发地址、定位、真实姓名、健康记录、心愿或车牌写进公开文件。车程按正常路况估算，不含停车及接驳。
2. 更新根目录 `weekend.json`。顶层为 `{updated, spots: []}`，日期均为 YYYY-MM-DD。每条需要稳定唯一的 `id`（小写字母、数字、短横线）、`name`、`type`（event、hiking、scenic、indoor）、`km`、`minutes`、`ring`（按 ≤15、≤60、≤120 分钟分别填 15、60、120）、`highlight`、`toilet`、`easyToilet`（布尔）、`rest`（撤退点）、`effort`（轻松、适中、费力）、`snack`、`warm`（可随时进室内）、`inside`（活动主要在室内）。需要先确认开放的去处加 `verify: true`，只在全部清单中展示。活动加 `start, end, schedule, source`，含首尾当天，来源用 HTTPS，周末不在日期范围内的自动隐藏。徒步加 `hike: {km, up, time, surface, slip, route}`，距离和爬升是数字，单位公里和米，其余为描述。徒步参数是按折返点估算的规划值，勿当作 GPS 实测。
3. 本机 `~/.local/share/tianshiyun/weekend_detail.json` 是以 id 为键的对象。每条的八个非空文本字段为 `navigation, parking, ticket, departure, crowds, facilities, meal, planB`。写清停车预算和票务核实渠道，点餐要确认配料与交叉接触。可选的同目录 `weekend_wishes.json` 是心愿数组，也接受 `{ "wishes": [] }`。由接收端将 `postWebhook` 的 `{ type: "weekend_wish", date, spotId, spotName, note }` 按 date + spotId 去重后写入，date 为所选出游日期，note 缺省空字符串。丈夫版只置顶今天及以后的愿望。保持本地文件权限 600。接收端落盘与通知由外部自动化负责。
4. 每次健康或周末更新都执行以下命令。校验失败请先补齐对应字段，不要用空清单覆盖。周末体感提示只使用近七天完整日热量记录和明确胀气记录。妻子端的“少走一点”只影响本次浏览，不发送体感信息。天气按余杭区域预报，30 分钟缓存，同周末 24 小时内可降级显示旧预报，按日选择、逐小时寻找日间连续两小时少雨时段。

```sh
node --test tests/*.test.mjs
node tools/build_husband.mjs
git add -- weekend.json husband/data.enc.json
git diff --cached --stat
```

确认公开内容和密文后再按上方授权发布流程操作。首批活动核对来源见各活动 source。其他参考包括[良渚博物院参观须知](https://www.lzmuseum.cn/ZuiXinGongGao/2024934396935.html)、[浙博预约](https://zjpc.zjmuseum.com.cn/museum/)、[杭野动物介绍](https://hzsp.com/itemlist/index.shtml)、[杭野停车与自驾](https://www.hzsp.com/itemlist/guide.shtml)、[下沙奥莱动物展区游记](https://travelnews.qunar.com/qa_strategy/hangzhou-xiasha-outlets-ice-ocean-world-kid-travel-guide)、[Open-Meteo 预报字段](https://open-meteo.com/en/docs)、[Monash 食物清单](https://monashfodmap.com/documents/192/3-step_FODMAP_Diet_2025_A4_info_sheet.pdf)、[外食配料与交叉接触](https://celiac.org/dining-and-social-eating/)。动物是否展出以当日园方确认为准。

## 周期同步 · v4.1

私有目录中可选的 `menstrual_cycle.json` 保存 `cycles`、`pmsLogs` 数组和顶层配置。文件不存在时继续兼容旧收件箱，格式无效则停止构建。更新后同时运行两条加密命令。手机在浏览器本地存储中保留明文记录，仅在私人设备使用。经期和情绪的修改复用已绑定的 HTTPS 通道，仓库只发布 AES-GCM 密文。

接收端处理 `type=cycle_log` 时请按 `updatedAt` 和记录 ID 去重，按北京时间解析日期。将 `cycleConfig` 展平合入档案，保留 `configAt`、每条记录的 `updatedAt` 和 `deletedStarts`（原开始日到删除时间的映射，改期同样保留）。`cycles` 是当前快照，不含旧备注，合并时保留已有备注。可复用 `mergeCycle`。动作有 `period_start`、`period_end`、`cycle_update`、`pms_alert`。若含 `pmsAlert`，按其 id 合并进 `pmsLogs`，仅 `remindHusband === true` 触发额外通知。跨域发送重试可能产生重复请求。接收端落盘、飞书通知与重新构建由外部自动化负责。

自动提醒在开启开关、有通道且页面可见时触发，每个预计经前窗口一次。看板高亮经期前两天、预计经前窗口及今天或昨天的主动提醒。来潮超出预期后等待实际记录，不生成虚构的新周期。以经期开始日为第 1 天，按下次来潮前 14 天估算排卵日，展示前 3 天至后 1 天。仅作关怀参考。

阶段和症状说明参考 [NHS 周期与排卵](https://www.nhs.uk/conditions/periods/fertility-in-the-menstrual-cycle/)、[NHS 经前症状](https://www.nhs.uk/conditions/pre-menstrual-syndrome/)、[Cleveland Clinic 周期阶段](https://my.clevelandclinic.org/health/body/10132-menstrual-cycle) 与[周期和肠胃症状综述](https://pubmed.ncbi.nlm.nih.gov/25788484/)。食材选择参考 [Monash 低 FODMAP 食物清单](https://www.monashfodmap.com/about-fodmap-and-ibs/high-and-low-fodmap-foods/)。

## 旅行问答 · v4.2

私有目录中可选的 `travel_inbox.json`（权限 600）保存旅行问答回复数组 `replies`。文件不存在时继续兼容旧收件箱。接收端处理 `type=travel_chat` 时，先用 `tools/travel_inbox.mjs` 校验字段并按 `questionId` 严格去重防重投，仅把脱敏旅行需求（绝不带健康记录、餐食、体感、经期或真实身份）经由噜噜转交生活旅行规划师，定稿后通过 `node tools/travel_inbox.mjs record` 写入本地 `travel_inbox.json`，再运行 `node tools/publish_inbox.mjs` 加密合并至 `agent_inbox.enc.json`（`travelReplies` 字段）。不写入 `agent_inbox.json`、`health_log.jsonl` 或丈夫看板 `husband/data.enc.json`。
