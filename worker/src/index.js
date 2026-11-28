// Workers 入口（保留：日后绑定自有域名时可独立部署）
// 同一份逻辑见 functions/_lib/license.js
import { handleLicenseRequest } from '../../functions/_lib/license.js';

export default {
  fetch(request, env) {
    return handleLicenseRequest(request, env);
  }
};
