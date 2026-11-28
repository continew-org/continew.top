import type { ResourceNeed, ResourcePartner } from './sponsors';

export interface ResolvedResourceNeed extends ResourceNeed {
  providers: ResourcePartner[];
}

/** 按需求 ID 而非展示名归集，同一伙伴的多笔当前贡献只署名一次。 */
export function resolveResourceNeeds(
  needs: readonly ResourceNeed[],
  partners: readonly ResourcePartner[],
): ResolvedResourceNeed[] {
  return needs.map((need) => {
    const providers = new Map<string, ResourcePartner>();
    for (const partner of partners) {
      if (partner.current === true && partner.needId === need.id && !providers.has(partner.name)) {
        providers.set(partner.name, partner);
      }
    }
    return { ...need, providers: [...providers.values()] };
  });
}
