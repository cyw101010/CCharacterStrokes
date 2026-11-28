// Pages Functions 路由：/api/*
import { handleLicenseRequest } from '../_lib/license.js';

export const onRequest = (context) => handleLicenseRequest(context.request, context.env);
