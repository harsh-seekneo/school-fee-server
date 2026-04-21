function requestContextMiddleware(req, res, next) {
  req.requestTime = new Date();
  next();
}

export default requestContextMiddleware;