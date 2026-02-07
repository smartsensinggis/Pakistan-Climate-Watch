import ee

# Initialize Earth Engine
ee.Initialize(project='climate-portal-475215')

# Pakistan boundary
pakistan = ee.FeatureCollection("FAO/GAUL/2015/level0") \
    .filter(ee.Filter.eq('ADM0_NAME', 'Pakistan'))

# Compute area (in km²)
area = pakistan.geometry().area().divide(1e6).getInfo()

print("✅ GEE Authentication successful!")
