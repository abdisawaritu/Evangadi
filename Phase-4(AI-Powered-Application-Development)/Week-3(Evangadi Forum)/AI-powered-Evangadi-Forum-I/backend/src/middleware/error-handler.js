import { StatusCodes } from 'http-status-codes';
import CustomAPIError from '../utils/errors/index.js';

export const errorHandler = (err, req, res, next) => {
  if (err?.code === 'ER_DUP_ENTRY') {
    return res
      .status(StatusCodes.BAD_REQUEST)
      .json({ msg: 'Duplicate value entered for a unique field' });
  }

  // Malformed JSON request body (raised by express.json()).
  if (err?.type === 'entity.parse.failed') {
    return res.status(StatusCodes.BAD_REQUEST).json({ msg: 'Invalid JSON body' });
  }

  // Other body parser rejections. An oversized body is over-length input: 400.
  if (err?.type === 'entity.too.large' || err?.type === 'parameters.too.many') {
    return res
      .status(StatusCodes.BAD_REQUEST)
      .json({ msg: 'Request body is too large' });
  }
  if (typeof err?.type === 'string' && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ msg: 'Invalid request body' });
  }

  // Safety net: a value longer than its database column is a client error.
  if (err?.code === 'ER_DATA_TOO_LONG') {
    return res.status(StatusCodes.BAD_REQUEST).json({ msg: 'Input is too long' });
  }

  if (err instanceof CustomAPIError) {
    return res.status(err.statusCode).json({ msg: err.message });
  }

  console.error('Unhandled API error:', err);
  return res
    .status(StatusCodes.INTERNAL_SERVER_ERROR)
    .json({ msg: 'Something went wrong try again later' });
};
