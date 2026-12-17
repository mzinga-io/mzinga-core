import { APIError, ValidationError } from 'mzinga/errors'

const handleError = (error, req) => {
  // Handle uniqueness error from MongoDB
  if (error.code === 11000 && error.keyValue) {
    throw new ValidationError(
      [
        {
          field: Object.keys(error.keyValue)[0],
          message: req.t('error:valueMustBeUnique'),
        },
      ],
      req.t,
    )
  } else if (error.code === 11000) {
    throw new APIError(req.t('error:valueMustBeUnique'), 400)
  } else {
    throw error
  }
}

export default handleError
