local list = quests()
local daily, done = 0, 0
for _, q in ipairs(list) do
  if q.daily then
    daily = daily + 1
    if q.progress >= q.target then done = done + 1 end
  end
end
title("Quest summary")
stat("Daily quests", done .. "/" .. daily)

local open = {}
for _, q in ipairs(list) do
  if q.progress < q.target then open[#open + 1] = q end
end
table.sort(open, function(a, b) return a.progress / a.target > b.progress / b.target end)
for i = 1, math.min(8, #open) do
  local q = open[i]
  row(q.title, math.floor(q.progress) .. " of " .. math.floor(q.target))
end
