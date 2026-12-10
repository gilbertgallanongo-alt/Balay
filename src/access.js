import { fail } from './validation.js';

// Collaborator 2's identity middleware must populate req.user from a session.
// Never accept an identity or role supplied by the request body or headers.
export const role = (...roles) => (req, res, next) => {
  if (!req.user) fail('Sign in required', 401);
  if (roles.length && !roles.includes(req.user.role)) fail('Access denied', 403);
  next();
};
