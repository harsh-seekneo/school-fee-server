function errorMiddleware(err, req, res, next) {
  const statusCode = err.statusCode || 500;

  return res.status(statusCode).json({
    success: false,
    message: err.message || 'An unexpected error occurred',
    details: err.details || null,
    stack: process.env.NODE_ENV === 'production' ? undefined : err.stack
  });
}

export default errorMiddleware;