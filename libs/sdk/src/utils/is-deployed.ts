import { getEnvConfig, isStageAllowed } from "@flex/utils";

import { getDomainRouteEntries } from "../route/route-entries";
import type { DomainConfig, DomainRoutes, IacDomainConfig } from "../types";

export function isDomainDeployed(config: IacDomainConfig) {
  return isStageAllowed(config.environments, getEnvConfig().stage);
}

export function isRouteDeployed<Config extends DomainConfig>(
  config: Config,
  routeKey: DomainRoutes<Config>,
) {
  const { stage } = getEnvConfig();

  if (!isStageAllowed(config.environments, stage)) return false;

  const routeConfig = getDomainRouteEntries(config.routes).find(
    (entry) => entry.routeKey === routeKey,
  )?.routeConfig;

  if (!routeConfig) return false;

  return isStageAllowed(routeConfig.environments, stage);
}
