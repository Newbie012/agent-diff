import { Config } from "effect"

export const registryUrl = Config.option(Config.string("ADIFF_REGISTRY"))

export const upgradeRoute = Config.option(Config.string("ADIFF_UPGRADE_ROUTE"))

export const pageDir = Config.option(Config.string("ADIFF_WEB_DIR"))

export const pagePort = Config.option(Config.string("PORT"))

export const sessionPath = Config.option(Config.string("ADIFF_SESSION"))
