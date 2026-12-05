package com.example.ui.util

import org.junit.Assert.assertEquals
import org.junit.Test

class ExternalUrlsTest {
  @Test
  fun `place url uses the api=1 contract`() {
    assertEquals(
      "https://www.google.com/maps/search/?api=1&query=23.7461,90.3742",
      ExternalUrls.googleMapsPlace(23.7461, 90.3742, "Dhanmondi Center"),
    )
  }

  @Test
  fun `directions url requests driving`() {
    assertEquals(
      "https://www.google.com/maps/dir/?api=1&destination=23.7461,90.3742&travelmode=driving",
      ExternalUrls.googleMapsDirections(23.7461, 90.3742),
    )
  }

  @Test
  fun `search encodes spaces and ampersands`() {
    assertEquals(
      "https://www.google.com/maps/search/?api=1&query=IELTS%20center%20Dhaka%20%26%20Sylhet",
      ExternalUrls.googleMapsSearch("IELTS center Dhaka & Sylhet"),
    )
  }

  @Test
  fun `negative and zero coordinates survive`() {
    assertEquals(
      "https://www.google.com/maps/search/?api=1&query=0.0,0.0",
      ExternalUrls.googleMapsPlace(0.0, 0.0, null),
    )
    assertEquals(
      "https://www.google.com/maps/dir/?api=1&destination=-33.8688,151.2093&travelmode=driving",
      ExternalUrls.googleMapsDirections(-33.8688, 151.2093),
    )
  }

  @Test
  fun `open library key is normalised`() {
    assertEquals("https://openlibrary.org/works/OL1W", ExternalUrls.openLibraryWork("/works/OL1W"))
    assertEquals("https://openlibrary.org/works/OL1W", ExternalUrls.openLibraryWork("works/OL1W"))
    assertEquals("https://openlibrary.org/works/OL1W", ExternalUrls.openLibraryWork(" OL1W "))
  }
}
