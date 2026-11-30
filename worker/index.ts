import { ApiError, errorResponse } from './lib/http.ts'
import { Router } from './lib/router.ts'
import { listUsersForReview, reviewUser } from './routes/admin.ts'
import {
  deleteReview,
  listReportedReviews,
  listReviews,
  moderateReview,
  replyToReview,
  reportReview,
  saveReview,
} from './routes/reviews.ts'
import { deleteImage, getImage, reorderImages, updateImage, uploadImage } from './routes/images.ts'
import {
  forgotPassword,
  login,
  logout,
  me,
  requestToSell,
  resendCode,
  resetPassword,
  signup,
  verifyEmail,
} from './routes/auth.ts'
import { studentsOnly } from './services/auth.ts'
import { getAvatar, removeAvatar, uploadAvatar } from './routes/avatars.ts'
import {
  listNotifications,
  markNotificationsRead,
  pushKey,
  removePushSubscription,
  savePushSubscription,
} from './routes/notifications.ts'
import {
  createBusiness,
  createListing,
  getMyBusiness,
  getMyListing,
  getMyListings,
  updateBusiness,
  updateListing,
} from './routes/seller.ts'
import {
  contactRedirect,
  createReport,
  getBusiness,
  getBusinesses,
  getCategories,
  getListing,
  getListings,
  sellerLinkRedirect,
} from './routes/public.ts'

// API conventions (plan §10): /api/v1 prefix, JSON, cursor pagination, consistent error body.
// Every seller/admin handler starts with requireUser(), which checks the session server-side.
// Browsing is for signed-in students only: studentsOnly() requires a session with a confirmed university email.
const router = new Router()
  .on('GET', '/api/v1/categories', getCategories)
  .on('GET', '/api/v1/listings', studentsOnly(getListings))
  .on('GET', '/api/v1/listings/:id', studentsOnly(getListing))
  .on('GET', '/api/v1/listings/:id/contact', studentsOnly(contactRedirect))
  .on('GET', '/api/v1/listings/:id/links/:linkId', studentsOnly(sellerLinkRedirect))
  .on('GET', '/api/v1/businesses', studentsOnly(getBusinesses))
  .on('GET', '/api/v1/businesses/:slug', studentsOnly(getBusiness))
  .on('POST', '/api/v1/reports', studentsOnly(createReport))
  // Seller ratings and reviews (writing needs a verified university account; reporting doesn't)
  .on('GET', '/api/v1/businesses/:slug/reviews', studentsOnly(listReviews))
  .on('POST', '/api/v1/businesses/:slug/reviews', saveReview)
  .on('DELETE', '/api/v1/businesses/:slug/reviews', deleteReview)
  .on('POST', '/api/v1/reviews/:id/reply', replyToReview)
  .on('POST', '/api/v1/reviews/:id/report', studentsOnly(reportReview))
  .on('POST', '/api/v1/auth/signup', signup)
  .on('POST', '/api/v1/auth/verify', verifyEmail)
  .on('POST', '/api/v1/auth/resend', resendCode)
  .on('POST', '/api/v1/auth/login', login)
  .on('POST', '/api/v1/auth/logout', logout)
  .on('POST', '/api/v1/auth/forgot', forgotPassword)
  .on('POST', '/api/v1/auth/reset', resetPassword)
  .on('GET', '/api/v1/auth/me', me)
  .on('POST', '/api/v1/me/seller-request', requestToSell)
  // Profile pictures
  .on('GET', '/api/v1/avatars/:id', studentsOnly(getAvatar))
  .on('POST', '/api/v1/me/avatar', uploadAvatar)
  .on('DELETE', '/api/v1/me/avatar', removeAvatar)
  // Notifications (the header bell)
  .on('GET', '/api/v1/me/notifications', listNotifications)
  .on('POST', '/api/v1/me/notifications/read', markNotificationsRead)
  .on('GET', '/api/v1/push/key', pushKey)
  .on('POST', '/api/v1/me/push', savePushSubscription)
  .on('POST', '/api/v1/me/push/remove', removePushSubscription)
  // Seller (approved students only; ownership enforced in SQL)
  .on('GET', '/api/v1/me/business', getMyBusiness)
  .on('POST', '/api/v1/businesses', createBusiness)
  .on('PATCH', '/api/v1/businesses/:id', updateBusiness)
  .on('GET', '/api/v1/me/listings', getMyListings)
  .on('GET', '/api/v1/me/listings/:id', getMyListing)
  .on('POST', '/api/v1/listings', createListing)
  .on('PATCH', '/api/v1/listings/:id', updateListing)
  // Listing photos (stored in R2; served through the Worker so hidden listings' photos stay hidden)
  .on('GET', '/api/v1/images/:id', studentsOnly(getImage))
  .on('POST', '/api/v1/listings/:id/images', uploadImage)
  .on('POST', '/api/v1/listings/:id/images/reorder', reorderImages)
  .on('PATCH', '/api/v1/listings/:id/images/:imageId', updateImage)
  .on('DELETE', '/api/v1/listings/:id/images/:imageId', deleteImage)
  // Admin
  .on('GET', '/api/v1/admin/users', listUsersForReview)
  .on('POST', '/api/v1/admin/users/:id/review', reviewUser)
  .on('GET', '/api/v1/admin/review-reports', listReportedReviews)
  .on('POST', '/api/v1/admin/reviews/:id/moderate', moderateReview)
  .on('GET', '/api/v1/health', () => Response.json({ ok: true }))

/**
 * CSRF defence for cookie-authenticated writes: browsers always send Origin on
 * cross-site POSTs, so reject any write whose Origin isn't this site. (SameSite=Lax
 * cookies and the JSON-only body requirement are additional layers.)
 */
function isCrossOriginWrite(request: Request, url: URL): boolean {
  if (request.method === 'GET' || request.method === 'HEAD') return false
  const origin = request.headers.get('origin')
  return origin !== null && origin !== url.origin
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    // Always use https on the live site, so sign-in cookies and passwords never travel unencrypted.
    // (Local development on http://localhost is left alone.)
    if (url.protocol === 'http:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) {
      url.protocol = 'https:'
      return Response.redirect(url.toString(), 308)
    }
    if (url.pathname.startsWith('/api/')) {
      const response = isCrossOriginWrite(request, url)
        ? errorResponse(new ApiError('FORBIDDEN', 'Cross-site request blocked'), crypto.randomUUID())
        : await router.handle(request, env, ctx)
      response.headers.set('x-content-type-options', 'nosniff')
      // Tell browsers to only ever use https for this site from now on.
      if (url.protocol === 'https:') response.headers.set('strict-transport-security', 'max-age=31536000')
      return response
    }
    // Everything else is served by static assets (SPA fallback configured in wrangler.jsonc).
    return new Response(null, { status: 404 })
  },
} satisfies ExportedHandler<Env>
