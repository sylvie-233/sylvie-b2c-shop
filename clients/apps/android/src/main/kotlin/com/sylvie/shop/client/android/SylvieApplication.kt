package com.sylvie.shop.client.android

import android.app.Application
import com.sylvie.shop.client.runtime.AndroidPlatform
import com.sylvie.shop.client.runtime.installCrashHandler
import com.sylvie.shop.client.shell.di.clientKoinModules
import org.koin.android.ext.koin.androidContext
import org.koin.core.context.startKoin

class SylvieApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        AndroidPlatform.init(this)
        installCrashHandler()
        startKoin {
            androidContext(this@SylvieApplication)
            modules(clientKoinModules())
        }
    }
}
