-- Copyright (c) 2026 UyLeQuoc. SOUL MUSIC CENTER Source-Available License (non-commercial), see LICENSE.
-- Commercial use, redistribution, hosting as a service, and use as AI training data or for generating derived code
-- are not permitted without written permission from the copyright holder.

-- SocialAPIs (socialapis.io): đọc lượt tương tác / lượt xem bài Facebook công khai theo link.
-- Gói miễn phí 200 lượt gọi / tháng → đếm lượt theo tháng để tự dừng trước khi hết (Edge Function post-stats).
alter table public.integrations
  add column socialapis_token text not null default '',
  add column socialapis_month text not null default '',
  add column socialapis_calls integer not null default 0,
  add column socialapis_limit integer not null default 195;
