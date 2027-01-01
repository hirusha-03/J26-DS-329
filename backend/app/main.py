from datetime import datetime

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.auth import require_user
from app.core.config import get_cors_origins
from app.core.supabase_client import supabase
from app.routers import disease, gps, inspections, mortality, plant_locations, plants, submissions, vine_measurement, vine_tracing, twin

app = FastAPI(
    title="Vanilla Monitor API",
    description="Backend API for plantation inspections, GPS tracking, and mortality reports.",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Retry-After"],
)

# Sign-in check (only when API_REQUIRE_AUTH=1). Disease guards its own routes: /status stays open.
signed_in = [Depends(require_user)]
app.include_router(plants.router, dependencies=signed_in)
app.include_router(plant_locations.router, dependencies=signed_in)
app.include_router(inspections.router, dependencies=signed_in)
app.include_router(submissions.router, dependencies=signed_in)
app.include_router(gps.router, dependencies=signed_in)
app.include_router(mortality.router, dependencies=signed_in)
app.include_router(disease.router)
app.include_router(twin.router, dependencies=signed_in)

app.include_router(vine_measurement.router, dependencies=signed_in)
app.include_router(vine_tracing.router, dependencies=signed_in)

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "timestamp": datetime.utcnow().isoformat(),
        "database_connected": supabase is not None
    }
