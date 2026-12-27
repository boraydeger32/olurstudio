/**
 * Rota kayıt merkezi.
 *
 * Her modül `export function registerXRoutes(router)` dışa aktarır.
 * Sıra önemlidir: daha özel yollar (örn. /admin/urunler/yeni) daha genel
 * olanlardan (/admin/urunler/:id) ÖNCE kaydedilmelidir; bunu her modül
 * kendi içinde sağlar, burada yalnızca modül sırası yönetilir.
 */

import { registerAdminAuthRoutes } from './admin/auth.js';
import { registerAdminSettingsRoutes } from './admin/settings.js';
import { registerAdminDashboardRoutes } from './admin/dashboard.js';
import { registerAdminOrderRoutes } from './admin/orders.js';
import { registerAdminCatalogRoutes } from './admin/catalog.js';
import { registerAdminMarketingRoutes } from './admin/marketing.js';

import { registerSystemRoutes } from './system.js';
import { registerApiRoutes } from './api.js';
import { registerCatalogRoutes } from './catalog.js';
import { registerProductRoutes } from './product.js';
import { registerCheckoutRoutes } from './checkout.js';
import { registerAccountRoutes } from './account.js';
import { registerShopRoutes } from './shop.js';

export function registerAllRoutes(router) {
  /* yönetim paneli (en özel ön ek) */
  registerAdminAuthRoutes(router);
  registerAdminDashboardRoutes(router);
  registerAdminOrderRoutes(router);
  registerAdminCatalogRoutes(router);
  registerAdminMarketingRoutes(router);
  registerAdminSettingsRoutes(router);

  /* sistem + api */
  registerSystemRoutes(router);
  registerApiRoutes(router);

  /* mağaza */
  registerProductRoutes(router);
  registerCheckoutRoutes(router);
  registerAccountRoutes(router);
  registerCatalogRoutes(router);
  registerShopRoutes(router);
}
