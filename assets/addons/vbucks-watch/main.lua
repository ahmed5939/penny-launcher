title("V-Bucks watch")
local total = 0
for _, m in ipairs(missions()) do
  if m.vbucks > 0 then
    total = total + m.vbucks
    row(m.title .. " · " .. math.floor(m.vbucks) .. " V-Bucks", m.zone .. ", power " .. math.floor(m.power))
  end
end
stat("On offer today", math.floor(total))
local held = 0
for _, a in ipairs(accounts()) do held = held + a.vbucks end
stat("Across your accounts", math.floor(held))
if total > 0 then notify(math.floor(total) .. " V-Bucks on offer today") end
