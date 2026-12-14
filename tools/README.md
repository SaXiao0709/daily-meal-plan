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
