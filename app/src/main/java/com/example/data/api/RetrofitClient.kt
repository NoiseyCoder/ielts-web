package com.example.data.api

import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.util.concurrent.TimeUnit

object RetrofitClient {

    private const val BASE_URL = "https://openlibrary.org/"
    private const val MAPBOX_BASE_URL = "https://api.mapbox.com/"
    private const val NOMINATIM_BASE_URL = "https://nominatim.openstreetmap.org/"

    private val moshi: Moshi by lazy {
        Moshi.Builder()
            .addLast(KotlinJsonAdapterFactory())
            .build()
    }

    private val okHttpClient: OkHttpClient by lazy {
        val logging = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BASIC
        }

        OkHttpClient.Builder()
            .addInterceptor { chain ->
                val original = chain.request()
                val request = original.newBuilder()
                    .header("User-Agent", "IeltsPrepBd-Android/1.0 (Education App; aenix.ifty@gmail.com)")
                    .header("Accept", "application/json")
                    .build()
                chain.proceed(request)
            }
            .addInterceptor(logging)
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(12, TimeUnit.SECONDS)
            .build()
    }

    private val retrofit: Retrofit by lazy {
        Retrofit.Builder()
            .baseUrl(BASE_URL)
            .client(okHttpClient)
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
    }

    private val mapboxRetrofit: Retrofit by lazy {
        Retrofit.Builder()
            .baseUrl(MAPBOX_BASE_URL)
            .client(okHttpClient)
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
    }

    private val nominatimRetrofit: Retrofit by lazy {
        Retrofit.Builder()
            .baseUrl(NOMINATIM_BASE_URL)
            .client(okHttpClient)
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
    }

    val ieltsResourceApi: IeltsResourceApiService by lazy {
        retrofit.create(IeltsResourceApiService::class.java)
    }

    val mapboxGeocodingApi: MapboxGeocodingService by lazy {
        mapboxRetrofit.create(MapboxGeocodingService::class.java)
    }

    val nominatimApi: NominatimApiService by lazy {
        nominatimRetrofit.create(NominatimApiService::class.java)
    }

    fun createPipedApi(baseUrl: String): PipedYouTubeApiService {
        val normalized = if (baseUrl.endsWith("/")) baseUrl else "$baseUrl/"
        return Retrofit.Builder()
            .baseUrl(normalized)
            .client(okHttpClient)
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
            .create(PipedYouTubeApiService::class.java)
    }
}
