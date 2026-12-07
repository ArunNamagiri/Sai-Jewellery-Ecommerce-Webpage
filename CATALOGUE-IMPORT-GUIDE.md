# Catalogue CSV import guide

The admin dashboard accepts CSV files with up to 250 product rows per import.

## Columns

Required: `name`, `category`, `metal_type`, `purity`, `weight_grams`.

Optional:
- `sku`: unique product code
- `description`
- `making_charge_mode`: `per_gram` or `fixed` (defaults to `per_gram`)
- `making_charge_per_gram`: custom rate; defaults to the store setting (initially ₹500/g)
- `uses_default_making_charge`: `true` or `false`; blank means `true`
- `making_charges`: legacy fixed charge when mode is `fixed`
- `stone_price`
- `craftsmanship_type`: `handmade` or `machine_made`
- `availability_type`: `ready_stock` or `custom_order`
- `stock_quantity`: non-negative integer
- `is_sample`: `true` for reference/sample designs, otherwise `false`
- `image_url`: optional HTTPS image URL

Excel: use **Save As → CSV UTF-8 (Comma delimited)** before importing. Image files can still be uploaded individually through the product editor. Do not mark sample catalogue images as actual stock; set `is_sample=true`.

The importer is transactional: if a row is invalid or a SKU conflicts, the import is rolled back and no partial catalogue is inserted.

## Suggested 250-product catalogue allocation

| Category | Target count |
|---|---:|
| Necklaces | 45 |
| Earrings | 40 |
| Bangles | 35 |
| Rings | 30 |
| Bridal Jewellery | 30 |
| Bracelets | 25 |
| Silver Jewellery | 25 |
| Pendants | 20 |
| **Total** | **250** |

These are planning targets only. Import actual product names, weights, rates, stock quantities and image URLs supplied by the store; the application does not invent real inventory.
