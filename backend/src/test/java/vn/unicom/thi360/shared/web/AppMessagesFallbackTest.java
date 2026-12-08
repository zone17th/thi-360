package vn.unicom.thi360.shared.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.lang.ref.Reference;
import java.lang.ref.WeakReference;
import java.net.URL;
import java.net.URLClassLoader;
import java.util.Collections;
import java.util.Enumeration;
import java.util.Locale;
import org.junit.jupiter.api.Test;

/**
 * UNI-3039: {@link AppMessages#defaultInstance()} shares one message source for the JVM. The first thread to load
 * {@link AppMessages} may run under an embedded Tomcat's web app class loader (a RANDOM_PORT test context starting up);
 * that loader serves no resource once its context closes, so a bundle first asked for afterwards was missing and the
 * raw key came back ({@code validation.pageQuery.page.min} in {@code LocaleErrorLocalizationIT}). The static source
 * must not keep that loader reachable either.
 */
class AppMessagesFallbackTest {
    private static final String KEY = "validation.pageQuery.page.min";

    @Test
    void fallbackMessagesNeitherNeedNorKeepTheContextClassLoaderTheyLoadedUnder() throws Exception {
        ClassLoader app = AppMessages.class.getClassLoader();
        StoppableLoader webapp = new StoppableLoader(app);
        try (FreshAppMessagesLoader fresh = new FreshAppMessagesLoader(app)) {
            Thread thread = Thread.currentThread();
            ClassLoader previous = thread.getContextClassLoader();
            Class<?> messages;
            thread.setContextClassLoader(webapp);
            try {
                messages = Class.forName(AppMessages.class.getName(), true, fresh);
            } finally {
                thread.setContextClassLoader(previous);
            }
            webapp.stop();

            Object instance = messages.getMethod("defaultInstance").invoke(null);
            Object english = messages.getMethod("get", Locale.class, String.class, Object[].class)
                    .invoke(instance, Locale.ENGLISH, KEY, new Object[0]);

            assertThat(english).isEqualTo("Page index must not be less than 0");

            WeakReference<ClassLoader> stopped = new WeakReference<>(webapp);
            webapp = null;
            for (int attempt = 0; attempt < 50 && stopped.get() != null; attempt++) {
                System.gc();
                Thread.sleep(20);
            }
            assertThat(stopped.get()).as("stopped loader reachable while the fallback source is alive").isNull();
            Reference.reachabilityFence(instance);
        }
    }

    /** Like Tomcat's web app loader after its context stops: no class, no resource. */
    private static final class StoppableLoader extends ClassLoader {
        private volatile boolean stopped;

        StoppableLoader(ClassLoader parent) {
            super(parent);
        }

        void stop() {
            stopped = true;
        }

        @Override
        protected Class<?> loadClass(String name, boolean resolve) throws ClassNotFoundException {
            if (stopped) throw new ClassNotFoundException(name);
            return super.loadClass(name, resolve);
        }

        @Override
        public URL getResource(String name) {
            return stopped ? null : super.getResource(name);
        }

        @Override
        public Enumeration<URL> getResources(String name) throws IOException {
            return stopped ? Collections.emptyEnumeration() : super.getResources(name);
        }
    }

    /** Defines its own, not yet initialized copy of {@link AppMessages}; every other class and resource is the app's. */
    private static final class FreshAppMessagesLoader extends URLClassLoader {
        FreshAppMessagesLoader(ClassLoader parent) {
            super(new URL[] {AppMessages.class.getProtectionDomain().getCodeSource().getLocation()}, parent);
        }

        @Override
        protected Class<?> loadClass(String name, boolean resolve) throws ClassNotFoundException {
            if (!name.equals(AppMessages.class.getName())) return super.loadClass(name, resolve);
            synchronized (getClassLoadingLock(name)) {
                Class<?> loaded = findLoadedClass(name);
                return loaded != null ? loaded : findClass(name);
            }
        }
    }
}
