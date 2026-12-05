package com.example.data.api

import com.example.data.api.models.IeltsResourceResponse
import retrofit2.http.GET
import retrofit2.http.Query

/**
 * RESTful API client interface for Open Library educational resources.
 * Working live endpoint: https://openlibrary.org/search.json
 */
interface IeltsResourceApiService {

    @GET("search.json")
    suspend fun searchIeltsResources(
        @Query("q") query: String,
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 10,
        @Query("sort") sort: String? = null
    ): IeltsResourceResponse
}
