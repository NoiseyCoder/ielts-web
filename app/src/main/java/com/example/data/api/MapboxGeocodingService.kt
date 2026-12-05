package com.example.data.api

import retrofit2.http.GET
import retrofit2.http.Query

interface MapboxGeocodingService {
    @GET("search/geocode/v6/forward")
    suspend fun forwardGeocode(
        @Query("q") query: String,
        @Query("country") country: String = "BD",
        @Query("limit") limit: Int = 3,
        @Query("access_token") accessToken: String
    ): MapboxGeocodeResponse
}

interface NominatimApiService {
    @GET("search")
    suspend fun searchLocation(
        @Query("q") query: String,
        @Query("format") format: String = "jsonv2",
        @Query("limit") limit: Int = 3,
        @Query("countrycodes") countryCodes: String = "bd"
    ): List<NominatimSearchResult>
}
