// Shared currency formatter — Indian Rupee, Indian digit grouping (e.g. ₹1,50,000.00)
export const formatCurrency = (amount, options = {}) => {
  const value = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    ...options,
  }).format(value);
};

// Same as above but without the currency symbol/code — just Indian-grouped digits.
// Useful for chart axis labels where a ₹ prefix is added separately.
export const formatNumberIN = (amount, options = {}) => {
  const value = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    ...options,
  }).format(value);
};
