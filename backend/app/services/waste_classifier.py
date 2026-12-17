
import os
import json

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv(
    os.path.join(os.path.dirname(__file__), "..", "..", ".env")
)

API_KEY = os.getenv("GEMINI_API_KEY")

if not API_KEY:
    raise RuntimeError("GEMINI_API_KEY is missing from backend/.env")

client = genai.Client(api_key=API_KEY)


def classify_waste(image_bytes: bytes, mime_type: str):

    prompt = """
    Analyze this waste image.

    Identify the main waste item and classify it into
    exactly one of these categories:
    - Biodegradable
    - Recyclable
    - Hazardous
    - Residual

    Return only valid JSON with these fields:
    {
        "item_name": "name of the item",
        "category": "one category",
        "confidence": 0.95,
        "disposal_instructions": "how to dispose of it"
    }

    Confidence must be a number between 0 and 1.
    If the image is unclear or does not contain waste,
    say so rather than guessing.
    """

    response = client.models.generate_content(
        model="gemini-3.8-flash",
        contents=[
            prompt,
            types.Part.from_bytes(
                data=image_bytes,
                mime_type=mime_type
            )
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json"
        )
    )

    return json.loads(response.text)
