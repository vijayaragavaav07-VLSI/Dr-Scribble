import assert from 'node:assert/strict';
import test from 'node:test';

import {
  clampZoom,
  computePinchZoom,
  getTouchDistance,
} from './map-gestures.ts';
import {
  buildGoogleMapsDirectionsUrl,
  calculateDistanceMeters,
  formatHospitalDistance,
  getFriendlyHospitalErrorMessage,
  HospitalLookupError,
  latLonToTileXY,
  parseOverpassHospitalsResponse,
} from './nearby-hospitals.ts';

test('calculateDistanceMeters computes accurate Haversine distance', () => {
  // Chennai Central to Marina Beach (~4.2 km)
  const meters = calculateDistanceMeters(13.0827, 80.2707, 13.05, 80.2824);
  assert.ok(meters > 3500 && meters < 4500, `Unexpected distance: ${meters}`);
});

test('formatHospitalDistance formats meters and kilometers cleanly', () => {
  assert.equal(formatHospitalDistance(450), '450 m');
  assert.equal(formatHospitalDistance(1420), '1.4 km');
  assert.equal(formatHospitalDistance(-1), 'Distance unavailable');
});

test('buildGoogleMapsDirectionsUrl returns clickable Google Maps directions URL', () => {
  assert.equal(
    buildGoogleMapsDirectionsUrl(13.0827, 80.2707),
    'https://www.google.com/maps/dir/?api=1&destination=13.0827,80.2707'
  );
});

test('latLonToTileXY projects coordinates into valid slippy tile range', () => {
  const { x, y } = latLonToTileXY(13.0827, 80.2707, 14);
  const max = Math.pow(2, 14);
  assert.ok(x >= 0 && x <= max);
  assert.ok(y >= 0 && y <= max);
});

test('parseOverpassHospitalsResponse parses nodes/ways, deduplicates, and sorts nearest first', () => {
  const sample = {
    elements: [
      {
        type: 'way',
        id: 202,
        center: { lat: 13.095, lon: 80.28 },
        tags: {
          name: 'Far Medical Center',
          amenity: 'hospital',
          emergency: 'yes',
          'addr:street': 'Anna Salai',
          'addr:city': 'Chennai',
          phone: '+91 44 2000 0000',
        },
      },
      {
        type: 'node',
        id: 101,
        lat: 13.083,
        lon: 80.271,
        tags: {
          name: 'Near General Hospital',
          amenity: 'hospital',
          'addr:suburb': 'Park Town',
        },
      },
      {
        type: 'node',
        id: 102,
        lat: 13.083,
        lon: 80.271,
        tags: {
          name: 'Near General Hospital',
          amenity: 'hospital',
        },
      },
    ],
  };

  const parsed = parseOverpassHospitalsResponse(sample, 13.0827, 80.2707);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'Near General Hospital');
  assert.equal(parsed[0].address, 'Park Town');
  assert.equal(parsed[0].hospitalType, 'Hospital');
  assert.equal(parsed[1].name, 'Far Medical Center');
  assert.equal(parsed[1].hospitalType, 'Emergency Hospital');
  assert.equal(parsed[1].phone, '+91 44 2000 0000');
  assert.ok(parsed[0].distanceMeters < parsed[1].distanceMeters);
});

test('parseOverpassHospitalsResponse throws HospitalLookupError on malformed payload', () => {
  assert.throws(
    () => parseOverpassHospitalsResponse({ unexpected: true }, 13.08, 80.27),
    (err) => err instanceof HospitalLookupError && err.kind === 'parse'
  );
});

test('getFriendlyHospitalErrorMessage hides raw HTTP codes and returns user-friendly copy', () => {
  const httpErr = new HospitalLookupError(
    'http',
    'Hospital lookup service is temporarily unavailable. Please try again.',
    406
  );
  assert.equal(
    getFriendlyHospitalErrorMessage(httpErr),
    'Hospital lookup service is temporarily unavailable. Please try again.'
  );
  const netErr = new Error('Network request failed');
  assert.equal(
    getFriendlyHospitalErrorMessage(netErr),
    'Unable to load nearby hospitals. Please check your connection.'
  );
});

test('map-gestures computes touch distance and smooth pinch zoom within bounds', () => {
  assert.equal(getTouchDistance({ pageX: 0, pageY: 0 }, { pageX: 30, pageY: 40 }), 50);
  assert.equal(computePinchZoom(14, 100, 200, 11, 17), 15);
  assert.equal(computePinchZoom(14, 100, 50, 11, 17), 13);
  assert.equal(clampZoom(20, 11, 17), 17);
  assert.equal(clampZoom(5, 11, 17), 11);
});
