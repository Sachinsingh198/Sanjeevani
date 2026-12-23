from pydantic import BaseModel, Field
from typing import Optional, Dict, Any, List

class VisionScreenResponse(BaseModel):
    screening_type: str
    biomarker: str
    sample_pixels: Optional[Dict[str, int]] = None
    calculated_index: float
    cutoff_threshold: Optional[float] = None
    risk_level: str
    clinical_recommendation: str
    roi_localization_method: str = Field("estimated", description="Method used to localize ROI: 'detected' (MediaPipe) or 'estimated' (fallback)")
    estimated_metric: Optional[str] = Field(None, description="Clinical estimate such as Hb (g/dL) or Serum Bilirubin (mg/dL)")
    confidence_score: Optional[float] = Field(None, description="Confidence score between 0.0 and 1.0 based on image lighting and ROI quality")
    quality_assessment: Optional[str] = Field(None, description="Lighting and photographic quality metrics")
    ayurvedic_recommendation: Optional[str] = Field(None, description="Ayurvedic CCRAS supportive dietary herbs")
    annotated_image_base64: Optional[str] = Field(None, description="Base64 encoded JPEG data URL showing diagnostic ROI and heatmap overlays")
    abdm_fhir_report: Optional[Dict[str, Any]] = Field(None, description="Structured HL7 ABDM FHIR DiagnosticReport & Observation bundle")
    visual_classification: Optional[str] = Field(None, description="Multimodal visual lesion/body classification headline")
    differential_possibilities: List[str] = Field(default_factory=list, description="Top differential visual possibilities")
    visual_observations: List[str] = Field(default_factory=list, description="Visual clinical observations extracted from the image")
    vision_provider: Optional[str] = Field(None, description="Multimodal model or CV engine used")
    mcp_tools_used: List[str] = Field(default_factory=list, description="Medical Vision MCP tools invoked")
    error: Optional[str] = None