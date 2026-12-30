# B站 Egern 伴随模块

与 [bilibiliEx](https://github.com/nekosayax/bilibiliEx) 共存的五个 Egern 模块，
设置入口都在 B 站 App「我的 → 更多服务」里。

## 安装

在 Egern 里按顺序添加以下模块（顺序重要，入口插入依赖它）：

1. bilibiliEx（上游）
2. 推荐过滤：`https://raw.githubusercontent.com/littker/bilibili-egern-modules/main/bili-rec-filter/bili-rec-filter.yaml`
3. 动态与评论：`https://raw.githubusercontent.com/littker/bilibili-egern-modules/main/bili-dyn-reply-filter/bili-dyn-reply-filter.yaml`
4. 弹幕过滤：`https://raw.githubusercontent.com/littker/bilibili-egern-modules/main/bili-dm-filter/bili-dm-filter.yaml`
5. 隐私：`https://raw.githubusercontent.com/littker/bilibili-egern-modules/main/bili-privacy/bili-privacy.yaml`
6. 空降助手：`https://raw.githubusercontent.com/littker/bilibili-egern-modules/main/bili-airborne/bili-airborne.yaml`

添加后断开重连一次 VPN，在 B 站「我的 → 更多服务」里改各模块设置。

## 模块说明

- **bili-rec-filter**：首页推荐流过滤（时长/播放量/关键词/分区/竖屏/屏蔽 UP，发布时间与点赞率靠补查）
- **bili-dyn-reply-filter**：隐藏带货动态、动态关键词屏蔽；评论过滤（带货/只@ /大肥鱼/等级/关键词/用户名）与默认排序
- **bili-dm-filter**：点播弹幕过滤（纯符号/刷屏/超长/空降打卡/引流广告/自定义规则），不处理直播弹幕
- **bili-privacy**：不记录观看（拦截心跳/历史上报）、首页推荐游客模式
- **bili-airborne**：空降助手（BilibiliSponsorBlock 社区标注）：提示弹幕 + 进度条章节标记，16 个服务器可选/测速/自动兜底；与 bilibiliEx 自带空降二选一，别同开

所有脚本 fail-open：解析异常时原样放行，不影响 App 正常使用。
