/** Epic sometimes uses a template family or a purchase expression as the title. */
export function isInternalShopTitle(title: string) {
  return (
    /\[VIRTUAL\]|\b(?:GameItem|AccountResource|Token|CampaignHeroLoadout)\s*:/i.test(
      title,
    ) || /^(?:Token|CampaignHeroLoadout)$/i.test(title.trim())
  )
}
